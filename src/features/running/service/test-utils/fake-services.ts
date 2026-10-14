import { vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";

import { createRunTracker } from "../run-tracker";
import { createRunRepository, RunStorageError } from "../../storage/run-repository";
import { fromLocal } from "../../model/geo";
import { DEFAULT_RUN_SETTINGS } from "../../model/config";

import type { WakeLockController, WakeLockState } from "../wake-lock";
import type { StepProvider } from "../step-provider";
import type { BackgroundNotice, LifecycleEvent, RunTrackerInstance, TrackerClock, TrackerLifecycle } from "../run-tracker";
import type { RunSessionLocks } from "../run-session-lock";
import type { LocationError, LocationListener, LocationProvider } from "../location-provider";
import type { Announcer } from "../announcer";
import type { RunRepository } from "../../storage/run-repository";
import type { RawFix, RunConfig, RunRecord, RunSettings } from "../../model/types";

/** Test doubles of the browser services used by the run tracker (deterministic, synthetic data, no real person). */

export const T0 = Date.UTC(2026, 8, 20, 7, 0, 0);
export const USER = "user-a";
const ORIGIN = { lat: 48.8556, lon: 2.2986 };

export type FakeClock = TrackerClock & { advance(ms: number): Promise<void> };

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

/** Manual clock: time only moves with advance(), which fires the due timers in order. */
export function createFakeClock(start = T0): FakeClock {
  let current = start;
  let counter = 0;
  const timers = new Map<number, { at: number; callback: () => void }>();
  return {
    now: () => current,
    setTimeout(callback, ms) {
      const id = ++counter;
      timers.set(id, { at: current + Math.max(0, ms), callback });
      return id;
    },
    clearTimeout(handle) {
      timers.delete(handle as number);
    },
    async advance(ms) {
      const end = current + ms;
      for (;;) {
        let nextId: number | null = null;
        for (const [id, timer] of timers) {
          if (timer.at > end) continue;
          if (nextId === null || timer.at < (timers.get(nextId)?.at ?? Infinity)) nextId = id;
        }
        if (nextId === null) break;
        const timer = timers.get(nextId);
        timers.delete(nextId);
        if (!timer) break;
        current = timer.at;
        timer.callback();
        await settle();
      }
      current = end;
      await settle();
    },
  };
}

/**
 * The store app's location service (@capgo/background-geolocation): it belongs to the app, so it outlives a reload of
 * the page. Share one between the trackers of two "pages" to simulate a reload of the web view.
 */
export interface FakeNativeGps {
  /** Location updates are on (the blue indicator on iOS, the notification on Android). */
  running: boolean;
  /** Stops asked for updates left by an earlier page (stopLeftover). */
  leftoverStops: number;
}

export const createFakeNativeGps = (): FakeNativeGps => ({ running: false, leftoverStops: 0 });

export interface FakeLocation extends LocationProvider {
  /** Watches created (a start while already active does not create one). */
  watchesCreated: number;
  /** The last listener given, kept even after stop() (to simulate a late browser callback). */
  lastListener: LocationListener | null;
  emit(fix: RawFix): void;
  fail(code: LocationError["code"]): void;
  /** The page goes away (reload of the web view): its calls no longer reach the native service, which keeps running. */
  unload(): void;
}

/** `nativeGps`: the GPS of the store app (kind "native", with stopLeftover), shared across the pages of a test. */
export function createFakeLocation(kind: LocationProvider["kind"] = "web", nativeGps?: FakeNativeGps): FakeLocation {
  let active = false;
  let listener: LocationListener | null = null;
  let loaded = true;
  const fake: FakeLocation = {
    kind: nativeGps ? "native" : kind,
    watchesCreated: 0,
    lastListener: null,
    support: () => ({ supported: true, reason: null }),
    permission: async () => "granted",
    start(next) {
      listener = next;
      fake.lastListener = next;
      if (!active) {
        active = true;
        fake.watchesCreated++;
        if (nativeGps && loaded) nativeGps.running = true;
      }
    },
    stop() {
      active = false;
      listener = null;
      if (nativeGps && loaded) nativeGps.running = false;
    },
    isActive: () => active,
    emit(fix) {
      listener?.onFix(fix);
    },
    fail(code) {
      listener?.onError({ code });
    },
    unload() {
      loaded = false;
    },
  };
  if (nativeGps) {
    fake.stopLeftover = () => {
      if (active || !loaded) return;
      nativeGps.leftoverStops++;
      nativeGps.running = false;
    };
  }
  return fake;
}

export interface FakeSteps extends StepProvider {
  starts: number;
  running: boolean;
  /** Every speed given to speedHint(). */
  speedHints: Array<{ speedMps: number | null; at: number }>;
  /** Motion data only (no step). */
  motion(at: number): void;
  step(count: number, at: number): void;
  /** Pedometer: steps the phone counts while no event reaches the page (screen locked), delivered by deliver(). */
  countSilently(count: number): void;
  /**
   * Pedometer: an event with everything counted so far (Android's first event after an unlock). Android: the first
   * one of a start is the origin of its count (0 steps, those counted before it are lost).
   */
  deliver(at: number): void;
  /** Pedometer: the catchUp() calls of the tracker. */
  catchUps: Array<{ at: number; staleSince: number | null }>;
  /** Pedometer: the catchUpTo() calls of the tracker (the past moments asked). */
  catchUpTos: number[];
  /** Pedometer: the system does not answer (iOS getMeasurement hanging): catchUp() and catchUpTo() never settle. */
  stalled: boolean;
}

/**
 * `source: "native"`: the phone's pedometer (native-step-provider.ts). It has data from its first event on, its total
 * only moves with an event, and catchUp() behaves like Android (waits for the next event when the page was hidden or
 * came back after the last one; no history, catchUpTo() answers null) or iOS (the exact count at once; catchUpTo():
 * the count at a past moment). Android counts from its first event (originAt(): that event; the steps counted before
 * it are dropped, those of a step() that is that event are its own), iOS from its start (originAt(), the steps
 * counted before the first event included). Its catchUp() answers even before any event (the tracker must not ask
 * then). `now` dates the steps counted silently (the test's clock).
 */
export function createFakeSteps(
  options: { needsPermission?: boolean; source?: StepProvider["source"]; catchUp?: "android" | "ios"; now?: () => number } = {},
): FakeSteps {
  const native = options.source === "native";
  /** Android's step counter: its count starts with its first event (see above). */
  const android = native && options.catchUp !== "ios";
  let callback: ((total: number, at: number) => void) | null = null;
  let total = 0;
  let counted = 0;
  /** What the phone counted, and when (the history of iOS). */
  let countedAt: Array<{ at: number; counted: number }> = [];
  let dataAt: number | null = null;
  let origin: number | null = null;
  /** Android: what the phone counted before the first event of this start (never reported). */
  let uncounted = 0;
  let waiting: Array<() => void> = [];
  const count = (steps: number, at: number | undefined) => {
    counted += steps;
    if (at !== undefined) countedAt.push({ at, counted });
  };
  const countAt = (end: number) => {
    let value: number | null = null;
    for (const point of countedAt) if (point.at <= end) value = point.counted;
    return value;
  };
  const wake = () => {
    const pending = waiting;
    waiting = [];
    for (const resolve of pending) resolve();
  };
  /** An event at `at` with everything counted so far; `own`: the steps counted with it (step()). */
  const emit = (at: number, own: number) => {
    if (!fake.running) return;
    if (android && origin === null) {
      origin = at;
      uncounted = counted - own;
    }
    dataAt = at;
    total = counted - uncounted;
    callback?.(total, at);
    wake();
  };
  const fake: FakeSteps = {
    source: native ? "native" : "motion",
    starts: 0,
    running: false,
    speedHints: [],
    catchUps: [],
    catchUpTos: [],
    stalled: false,
    support: () => ({ supported: true, needsPermission: options.needsPermission ?? false }),
    requestPermission: async () => "granted",
    start(onSteps) {
      callback = onSteps;
      total = 0;
      counted = 0;
      const startedAt = options.now?.();
      countedAt = startedAt === undefined ? [] : [{ at: startedAt, counted: 0 }];
      origin = android ? null : (startedAt ?? null);
      uncounted = 0;
      dataAt = null;
      fake.running = true;
      fake.starts++;
    },
    stop() {
      callback = null;
      fake.running = false;
      wake();
    },
    hasData: () => dataAt !== null,
    lastDataAt: () => dataAt,
    cadenceSpm: () => null,
    speedHint(speedMps, at) {
      fake.speedHints.push({ speedMps, at });
    },
    motion(at) {
      if (fake.running) dataAt = at;
    },
    step(steps, at) {
      if (!fake.running) return;
      count(steps, at);
      emit(at, steps);
    },
    countSilently(steps) {
      if (fake.running) count(steps, options.now?.());
    },
    deliver(at) {
      emit(at, 0);
    },
  };
  if (native) {
    const never = new Promise<never>(() => undefined);
    fake.originAt = () => (fake.running ? origin : null);
    fake.catchUp = (at, staleSince) => {
      fake.catchUps.push({ at, staleSince });
      if (!fake.running) return null;
      if (options.catchUp === "ios") return fake.stalled ? never : Promise.resolve().then(() => fake.deliver(at));
      if (staleSince === null || (dataAt !== null && dataAt > staleSince)) return null;
      return new Promise<void>((resolve) => waiting.push(resolve));
    };
    fake.catchUpTo = (end) => {
      fake.catchUpTos.push(end);
      if (!fake.running || options.catchUp !== "ios") return null;
      return fake.stalled ? never : Promise.resolve(countAt(end));
    };
  }
  return fake;
}

/** `set(state)` simulates the browser: the lock released and refused again ("denied"), or taken back. */
export function createFakeWakeLock() {
  let current: WakeLockState = "inactive";
  const listeners = new Set<(state: WakeLockState) => void>();
  const set = (next: WakeLockState) => {
    if (next === current) return;
    current = next;
    for (const listener of [...listeners]) listener(next);
  };
  const controller = {
    enable: vi.fn(async () => {
      set("active");
      return current;
    }),
    disable: vi.fn(async () => {
      set("inactive");
    }),
    state: () => current,
    subscribe: (listener: (state: WakeLockState) => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set,
  } satisfies WakeLockController & { set(state: WakeLockState): void };
  return controller;
}

/** The system notification of a hidden web run (BackgroundNotice). */
export function createFakeBackgroundNotice() {
  return { hidden: vi.fn(), visible: vi.fn() } satisfies BackgroundNotice;
}

export function createFakeLocks(): RunSessionLocks & { heldIds: Set<string> } {
  const heldIds = new Set<string>();
  return {
    heldIds,
    async acquire(sessionId) {
      if (heldIds.has(sessionId)) return null;
      heldIds.add(sessionId);
      return { release: () => heldIds.delete(sessionId) };
    },
    async held() {
      return new Set(heldIds);
    },
  };
}

export function createFakeLifecycle(): TrackerLifecycle & { emit(event: LifecycleEvent): void; listenerCount(): number } {
  const listeners = new Set<(event: LifecycleEvent) => void>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(event) {
      for (const listener of [...listeners]) listener(event);
    },
    listenerCount: () => listeners.size,
  };
}

export function createFakeAnnouncer() {
  return {
    unlock: vi.fn(),
    available: () => true,
    announce: vi.fn(),
    cancel: vi.fn(),
  } satisfies Announcer;
}

export function runConfig(overrides: Partial<RunConfig> = {}, settings: Partial<RunSettings> = {}): RunConfig {
  return {
    mode: "free",
    goal: null,
    intervals: null,
    settings: { ...DEFAULT_RUN_SETTINGS, countSteps: false, ...settings },
    weightKg: 70,
    weightSource: "profile",
    stepLengthM: null,
    stepLengthSource: null,
    ...overrides,
  };
}

/** A position `y` metres north of a fixed synthetic origin, reported with 5 m accuracy. */
export function fixAt(now: number, y: number, speed: number | null): RawFix {
  const position = fromLocal(ORIGIN, 0, y);
  const { lat, lon } = position;
  return { timestamp: now, receivedAt: now, lat, lon, accuracy: 5, altitude: null, altitudeAccuracy: null, speed, heading: null };
}

/** A runner going north, one fix per second. */
export function createRunner(clock: FakeClock, location: FakeLocation, startY = 0) {
  let y = startY;
  return {
    get y() {
      return y;
    },
    async move(seconds: number, speedMps: number) {
      for (let i = 0; i < seconds; i++) {
        await clock.advance(1_000);
        y += speedMps;
        location.emit(fixAt(clock.now(), y, speedMps));
      }
    },
    async stand(seconds: number) {
      for (let i = 0; i < seconds; i++) {
        await clock.advance(1_000);
        location.emit(fixAt(clock.now(), y, 0));
      }
    },
  };
}

/** Repository whose appendRecords can be made to fail (quota), to test that nothing is lost. */
export function createFailingRepository(inner: RunRepository) {
  const control = {
    failures: 0,
    failWhen: null as ((records: RunRecord[]) => boolean) | null,
    appendCalls: 0,
  };
  const repository: RunRepository = {
    ...inner,
    async appendRecords(sessionId, records, patch) {
      control.appendCalls++;
      if (control.failures > 0 || control.failWhen?.(records)) {
        if (control.failures > 0) control.failures--;
        throw new RunStorageError("quota", "appendRecords: storage quota exceeded");
      }
      return inner.appendRecords(sessionId, records, patch);
    },
  };
  return { repository, control };
}

export interface TrackerEnv {
  tracker: RunTrackerInstance;
  repository: RunRepository;
  factory: IDBFactory;
  clock: FakeClock;
  location: FakeLocation;
  steps: FakeSteps;
  wakeLock: ReturnType<typeof createFakeWakeLock>;
  announcer: ReturnType<typeof createFakeAnnouncer>;
  backgroundNotice: ReturnType<typeof createFakeBackgroundNotice>;
  locks: ReturnType<typeof createFakeLocks>;
  lifecycle: ReturnType<typeof createFakeLifecycle>;
  onFinished: ReturnType<typeof vi.fn>;
}

/** A tracker on fake services. Pass the same factory, clock and locks to simulate a reload of the page. */
export interface TrackerEnvOptions {
  factory?: IDBFactory;
  clock?: FakeClock;
  locks?: ReturnType<typeof createFakeLocks>;
  /** Wraps the IndexedDB repository (e.g. createFailingRepository). */
  repository?: (inner: RunRepository) => RunRepository;
  /** Account the page resolves now (RunTrackerDeps.currentOwner). */
  currentOwner?: () => string | null | undefined;
  /** "native": the GPS of the store app, which keeps recording in the background. */
  locationKind?: LocationProvider["kind"];
  /** The store app's location service, shared with the other pages of the test (a reload keeps it running). */
  nativeGps?: FakeNativeGps;
  /** "native": the phone's pedometer of the store app (see createFakeSteps). */
  stepSource?: StepProvider["source"];
  stepCatchUp?: "android" | "ios";
}

export function createTrackerEnv(options: TrackerEnvOptions = {}): TrackerEnv {
  const factory = options.factory ?? new IDBFactory();
  const inner = createRunRepository(factory);
  const repository = options.repository ? options.repository(inner) : inner;
  const clock = options.clock ?? createFakeClock();
  const location = createFakeLocation(options.locationKind, options.nativeGps);
  const steps = createFakeSteps({ source: options.stepSource, catchUp: options.stepCatchUp, now: clock.now });
  const wakeLock = createFakeWakeLock();
  const announcer = createFakeAnnouncer();
  const backgroundNotice = createFakeBackgroundNotice();
  const locks = options.locks ?? createFakeLocks();
  const lifecycle = createFakeLifecycle();
  const onFinished = vi.fn();
  const tracker = createRunTracker({
    repository,
    location,
    steps,
    wakeLock,
    announcer,
    backgroundNotice,
    locks,
    clock,
    lifecycle,
    newId: () => crypto.randomUUID(),
    onFinished,
    ...(options.currentOwner ? { currentOwner: options.currentOwner } : {}),
  });
  return { tracker, repository, factory, clock, location, steps, wakeLock, announcer, backgroundNotice, locks, lifecycle, onFinished };
}
