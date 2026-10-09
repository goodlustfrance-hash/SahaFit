import { vi } from "vitest";

import type { WakeLockController, WakeLockState } from "@/features/running/service/wake-lock";
import type { AnnounceOptions, Announcer } from "@/features/running/service/announcer";
import type { KeyValueStorage } from "../hiit-storage";
import type { HiitRunLock, HiitRunLocks } from "../hiit-run-lock";
import type { HiitActiveChanges, HiitClock, HiitLifecycle, HiitLifecycleEvent, HiitSessionSink } from "../hiit-controller";
import type { AudioContextLike, GainLike, OscillatorLike } from "../hiit-audio";
import type { HiitWorkoutSession } from "../../model/workout-session";

/** Test doubles of the browser services used by the HIIT services (deterministic, synthetic data, no real person). */

export const T0 = Date.UTC(2026, 8, 24, 7, 0, 0);

export type FakeClock = HiitClock & {
  /** Moves time forward, firing the due timers in order (a visible page). */
  advance(ms: number): void;
  /** Time passes without any timer running (a frozen or suspended page): the overdue ones fire at the next advance. */
  jump(ms: number): void;
  /** The device clock is changed (negative: set back); timers keep their delays, like real ones. */
  shiftWall(ms: number): void;
  pendingTimers(): number;
};

/** Wall clock (now) plus a monotonic clock for the timers: setTimeout delays do not depend on the wall clock. */
export function createFakeClock(start = T0): FakeClock {
  let wall = start;
  let mono = 0;
  let counter = 0;
  const timers = new Map<number, { at: number; callback: () => void }>();
  return {
    now: () => wall,
    setTimeout(callback, ms) {
      const id = ++counter;
      timers.set(id, { at: mono + Math.max(0, ms), callback });
      return id;
    },
    clearTimeout(handle) {
      timers.delete(handle as number);
    },
    advance(ms) {
      const end = mono + ms;
      for (;;) {
        let nextId: number | null = null;
        let nextAt = Infinity;
        for (const [id, timer] of timers) {
          if (timer.at <= end && timer.at < nextAt) {
            nextId = id;
            nextAt = timer.at;
          }
        }
        if (nextId === null) break;
        const timer = timers.get(nextId);
        timers.delete(nextId);
        if (!timer) break;
        const delta = Math.max(0, timer.at - mono);
        mono += delta;
        wall += delta;
        timer.callback();
      }
      wall += end - mono;
      mono = end;
    },
    jump(ms) {
      wall += ms;
      mono += ms;
    },
    shiftWall(ms) {
      wall += ms;
    },
    pendingTimers: () => timers.size,
  };
}

export interface FakeLifecycle extends HiitLifecycle {
  emit(event: HiitLifecycleEvent): void;
  listeners(): number;
}

export function createFakeLifecycle(): FakeLifecycle {
  const listeners = new Set<(event: HiitLifecycleEvent) => void>();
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
    listeners: () => listeners.size,
  };
}

export function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

export interface FakeGain extends GainLike {
  connected: boolean;
}

export interface FakeOscillator extends OscillatorLike {
  hz: number | null;
  startAt: number | null;
  stoppedAt: number | null;
  output: FakeGain | null;
}

export type FakeAudioContext = AudioContextLike & {
  oscillators: FakeOscillator[];
  resumeCalls: number;
  /** The browser suspends the context: the audio clock stops. */
  suspend(state?: "suspended" | "interrupted"): void;
  /** Oscillators still connected (they can be heard, now or at their start time). */
  audible(): FakeOscillator[];
};

/**
 * Audio clock = wall time since T0 (seconds) while running; it stops while suspended and continues from there once
 * resumed, like a real AudioContext. resume() resolves on the next microtask.
 */
export function createFakeAudioContext(clock: { now(): number }, options: { state?: string } = {}): FakeAudioContext {
  let state = options.state ?? "running";
  let frozenAt: number | null = state === "running" ? null : 0;
  let lostS = 0;
  const wallSeconds = () => (clock.now() - T0) / 1000;
  const context: FakeAudioContext = {
    get state() {
      return state;
    },
    get currentTime() {
      return frozenAt ?? wallSeconds() - lostS;
    },
    destination: { kind: "destination" },
    oscillators: [],
    resumeCalls: 0,
    resume() {
      context.resumeCalls++;
      return Promise.resolve().then(() => {
        if (frozenAt !== null) lostS = wallSeconds() - frozenAt;
        frozenAt = null;
        state = "running";
      });
    },
    suspend(next = "suspended") {
      frozenAt = context.currentTime;
      state = next;
    },
    createOscillator() {
      const oscillator: FakeOscillator = {
        type: "sine",
        hz: null,
        startAt: null,
        stoppedAt: null,
        output: null,
        frequency: {
          setValueAtTime(value: number) {
            oscillator.hz = value;
          },
          exponentialRampToValueAtTime: () => undefined,
        },
        connect(node: FakeGain) {
          oscillator.output = node;
        },
        start(when = 0) {
          oscillator.startAt = when;
        },
        stop(when = 0) {
          oscillator.stoppedAt = when;
        },
      };
      context.oscillators.push(oscillator);
      return oscillator;
    },
    createGain() {
      const gain: FakeGain = {
        connected: false,
        gain: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined },
        connect() {
          gain.connected = true;
        },
        disconnect() {
          gain.connected = false;
        },
      };
      return gain;
    },
    audible: () => context.oscillators.filter((oscillator) => oscillator.output?.connected === true),
  };
  return context;
}

export type FakeAnnouncer = Announcer & { spoken: string[]; options: AnnounceOptions[]; unlocks: number; voices: boolean };

export function createFakeAnnouncer(): FakeAnnouncer {
  const announcer: FakeAnnouncer = {
    spoken: [],
    options: [],
    unlocks: 0,
    voices: true,
    unlock: () => {
      announcer.unlocks++;
    },
    available: () => announcer.voices,
    announce: (text, options) => {
      if (!text) return;
      announcer.spoken.push(text);
      announcer.options.push(options);
    },
    cancel: vi.fn(),
  };
  return announcer;
}

export type FakeWakeLock = WakeLockController & { enables: number; disables: number; current: WakeLockState };

export function createFakeWakeLock(): FakeWakeLock {
  const listeners = new Set<(state: WakeLockState) => void>();
  const lock: FakeWakeLock = {
    enables: 0,
    disables: 0,
    current: "inactive",
    enable() {
      lock.enables++;
      lock.current = "active";
      for (const listener of listeners) listener("active");
      return Promise.resolve(lock.current);
    },
    disable() {
      lock.disables++;
      lock.current = "inactive";
      for (const listener of listeners) listener("inactive");
      return Promise.resolve();
    },
    state: () => lock.current,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return lock;
}

export type FakeSessions = HiitSessionSink & {
  /** Stored sessions; `rating` may be null once cleared (the sync schema accepts null). */
  stored: Map<string, Omit<HiitWorkoutSession, "rating"> & { rating?: number | null }>;
  adds: HiitWorkoutSession[];
  updates: Array<{ id: string; patch: { rating: number | null; status: "completed" } }>;
  failWrites: boolean;
};

export function createFakeSessions(): FakeSessions {
  const sessions: FakeSessions = {
    stored: new Map(),
    adds: [],
    updates: [],
    failWrites: false,
    has: (id) => sessions.stored.has(id),
    add(session) {
      sessions.adds.push(session);
      if (sessions.failWrites) return false;
      sessions.stored.set(session.id, structuredClone(session));
      return true;
    },
    update(id, patch) {
      sessions.updates.push({ id, patch });
      const stored = sessions.stored.get(id);
      if (!stored || sessions.failWrites) return false;
      sessions.stored.set(id, { ...stored, ...patch });
      return true;
    },
  };
  return sessions;
}

export interface FakeLockManager {
  /** Names held by any tab. */
  held: Set<string>;
  /** The locks of one tab (one page): close() releases them all, like a closed or reloaded tab. */
  tab(): HiitRunLocks & { close(): void };
}

/**
 * The browser's lock manager shared by the tabs of a test. Like navigator.locks.request(), a request is registered
 * synchronously when acquire() is called, and its answer comes on a microtask.
 */
export function createFakeLockManager(): FakeLockManager {
  const held = new Set<string>();
  return {
    held,
    tab() {
      const mine = new Set<string>();
      return {
        acquire(runId) {
          if (held.has(runId)) return Promise.resolve().then(() => null);
          held.add(runId);
          mine.add(runId);
          let released = false;
          const lock: HiitRunLock = {
            release() {
              if (released) return;
              released = true;
              // Already dropped when the tab closed: the name may belong to another tab by now
              if (mine.delete(runId)) held.delete(runId);
            },
          };
          return Promise.resolve().then(() => lock);
        },
        held: () => Promise.resolve(new Set(held)),
        close() {
          for (const name of mine) held.delete(name);
          mine.clear();
        },
      };
    },
  };
}

export type FakeActiveChanges = HiitActiveChanges & {
  /** Another tab wrote the stored session (the window "storage" event of the active key). */
  emit(): void;
  listeners(): number;
};

export function createFakeActiveChanges(): FakeActiveChanges {
  const listeners = new Set<() => void>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit() {
      for (const listener of [...listeners]) listener();
    },
    listeners: () => listeners.size,
  };
}

/** Lets pending promise callbacks (audio resume, wake lock) run. */
export const flushMicrotasks = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};
