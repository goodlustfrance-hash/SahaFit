import { describe, expect, it, vi } from "vitest";

import {
  T0,
  createFakeActiveChanges,
  createFakeAnnouncer,
  createFakeAudioContext,
  createFakeClock,
  createFakeLifecycle,
  createFakeLockManager,
  createFakeSessions,
  createFakeWakeLock,
  flushMicrotasks,
  memoryStorage,
} from "./test-utils/fakes";
import { sanitizeSettings } from "../model/settings";
import { heartbeat, planPosition, startRun } from "../model/session";
import { HIIT_ACTIVE_KEY, HIIT_SETTINGS_KEY, createHiitStorage } from "./hiit-storage";
import { HEARTBEAT_MS, HiitControllerError, LOOKAHEAD_MS, createHiitController } from "./hiit-controller";
import { createHiitAudio } from "./hiit-audio";

import type { FakeActiveChanges, FakeAudioContext, FakeClock, FakeSessions, FakeWakeLock } from "./test-utils/fakes";
import type { HiitRun } from "../model/types";
import type { HiitStorage } from "./hiit-storage";
import type { HiitRunLocks } from "./hiit-run-lock";
import type { HiitEvent } from "./hiit-events";
import type { HiitRemoteRater, HiitRemoteRatingOutcome } from "./hiit-controller";

// Tabata, 1 block, prepare 10 s: prepare [0,10) · work [10,30) · rest [30,40) · … · last work [220,240) · end 240 s
const SETTINGS = sanitizeSettings({ format: "tabata", blocks: 1, prepareS: 10, moves: ["burpees"] });
const CATALOG = { burpees: { exerciseId: "ex-burpees", nameFr: "Burpees", nameEn: "Burpees" } };
const TOTAL_MS = 240_000;

interface SetupOptions {
  memory?: ReturnType<typeof memoryStorage>;
  sessions?: FakeSessions;
  start?: number;
  /** The locks of this page; by default a lock manager of its own (a page alone in its browser). */
  locks?: HiitRunLocks;
  activeChanges?: FakeActiveChanges;
  /**
   * Prefix of the run ids of this page ("id" by default: hiit-id-1, hiit-id-2…). Two tabs of one test get different
   * prefixes: a shared id would make the second session "already completed", or its lock taken, for the wrong reason.
   */
  idPrefix?: string;
  /** Wraps the HIIT storage the controller uses (a broken storage); `storage` and `storedRun` still read the real one. */
  wrapStorage?: (storage: HiitStorage) => HiitStorage;
}

function setup(options: SetupOptions = {}) {
  const clock: FakeClock = createFakeClock(options.start ?? T0);
  const lifecycle = createFakeLifecycle();
  const memory = options.memory ?? memoryStorage();
  const calls: string[] = [];
  const storage = createHiitStorage(() => ({
    getItem: (key) => memory.getItem(key),
    setItem: (key, value) => {
      calls.push(`write:${key}`);
      memory.setItem(key, value);
    },
    removeItem: (key) => memory.removeItem(key),
  }));
  const announcer = createFakeAnnouncer();
  const unlock = announcer.unlock;
  announcer.unlock = () => {
    calls.push("unlock");
    unlock();
  };
  const vibrations: Array<number | number[]> = [];
  let context: FakeAudioContext | null = null;
  const audio = createHiitAudio({
    createContext: () => {
      context = createFakeAudioContext(clock);
      return context;
    },
    announcer,
    vibrate: (pattern) => {
      vibrations.push(pattern);
    },
  });
  const wakeLocks: FakeWakeLock[] = [];
  const sessions = options.sessions ?? createFakeSessions();
  const locks = options.locks ?? createFakeLockManager().tab();
  const activeChanges = options.activeChanges ?? createFakeActiveChanges();
  const idPrefix = options.idPrefix ?? "id";
  let ids = 0;
  const controller = createHiitController({
    clock,
    lifecycle,
    storage: options.wrapStorage ? options.wrapStorage(storage) : storage,
    audio,
    createWakeLock: () => {
      const lock = createFakeWakeLock();
      const enable = lock.enable;
      lock.enable = () => {
        calls.push("wake");
        return enable();
      };
      wakeLocks.push(lock);
      return lock;
    },
    sessions,
    locks,
    activeChanges,
    newId: () => `${idPrefix}-${++ids}`,
  });
  const events: HiitEvent[] = [];
  controller.subscribe((event) => events.push(event));
  controller.setCueFormatter((event) => (event.kind === "phase" ? `${event.interval.kind}:${event.interval.index}` : `finished:${event.early}`));

  const state = () => controller.store.getState();
  const position = () => {
    const { run, plan, now } = state();
    return run && plan ? planPosition(run, plan, now) : null;
  };
  const storedRun = () => storage.readActive();
  return {
    clock,
    lifecycle,
    memory,
    storage,
    announcer,
    vibrations,
    context: () => context as FakeAudioContext,
    wakeLocks,
    sessions,
    locks,
    activeChanges,
    controller,
    events,
    calls,
    state,
    position,
    storedRun,
  };
}

const eventsOf = (events: HiitEvent[], type: HiitEvent["type"]) => events.filter((event) => event.type === type);
const ms = (seconds: number) => Math.round(seconds * 1000);

/** The code of the HiitControllerError thrown by `action`; null when it does not throw. */
const errorCode = (action: () => unknown): string | null => {
  try {
    action();
  } catch (error) {
    return error instanceof HiitControllerError ? error.code : String(error);
  }
  return null;
};

const present = <T>(value: T | null | undefined): T => {
  if (value === null || value === undefined) throw new Error("expected a value");
  return value;
};

/** Two tabs (or windows) of one browser: shared localStorage, workout history and lock manager; run ids of their own. */
function twoTabs() {
  const memory = memoryStorage();
  const sessions = createFakeSessions();
  const browser = createFakeLockManager();
  const aLocks = browser.tab();
  const bLocks = browser.tab();
  const a = setup({ memory, sessions, locks: aLocks, idPrefix: "a" });
  const b = setup({ memory, sessions, locks: bLocks, idPrefix: "b" });
  return { memory, sessions, browser, aLocks, bLocks, a, b };
}

/** The locks of a browser without Web Locks: always granted, so nothing stops a second tab. Releases are recorded. */
function unguardedLocks(): HiitRunLocks & { released: string[] } {
  const released: string[] = [];
  return {
    released,
    acquire: async (runId) => ({
      release: () => {
        released.push(runId);
      },
    }),
    held: async () => new Set<string>(),
  };
}

/**
 * Two tabs of a browser without Web Locks: tab A runs a session, and tab B, opened 20 s in, took back a paused copy of it
 * with restore() (paused at A's heartbeat of 20 s).
 */
async function staleCopy() {
  const memory = memoryStorage();
  const sessions = createFakeSessions();
  const bLocks = unguardedLocks();
  const a = setup({ memory, sessions, locks: unguardedLocks(), idPrefix: "a" });
  const run = a.controller.start(SETTINGS, CATALOG);
  a.clock.advance(20_000);
  const b = setup({ memory, sessions, locks: bLocks, idPrefix: "b", start: T0 + 20_000 });
  b.controller.restore();
  await flushMicrotasks();
  // B wrote its paused copy: tab A, running, gets the storage event and ignores it
  a.activeChanges.emit();
  return { memory, sessions, a, b, run, bLocks };
}

/** A finished session of the page, uploaded then removed locally by the sync: its feeling goes to the server copy. */
function syncedSession() {
  const env = setup();
  const run = env.controller.start(SETTINGS, CATALOG);
  env.clock.advance(60_000);
  env.controller.finish();
  const local = present(env.sessions.stored.get(run.id));
  env.sessions.stored.delete(run.id);
  return { env, run, local };
}

interface RaterCall {
  id: string;
  rating: number | null;
  answer(outcome: HiitRemoteRatingOutcome): void;
}

/** A remote rater whose answers the test gives, one call at a time. */
function createDeferredRater() {
  const calls: RaterCall[] = [];
  const rater: HiitRemoteRater = (id, rating) =>
    new Promise<HiitRemoteRatingOutcome>((resolve) => {
      calls.push({ id, rating, answer: resolve });
    });
  return { rater, calls, sent: () => calls.map((call) => [call.id, call.rating]) };
}

/** The ratingPending flag of a history entry: null once the feeling reached the server copy (or was never pending). */
const pendingOf = (env: ReturnType<typeof setup>, id: string) => env.controller.historyEntry(id)?.ratingPending ?? null;

describe("start", () => {
  it("unlocks audio, speech and the wake lock synchronously, before anything is stored", () => {
    const env = setup();
    const run = env.controller.start(SETTINGS, CATALOG);
    expect(run.id).toBe("hiit-id-1");
    expect(run.status).toBe("running");
    expect(env.announcer.unlocks).toBe(1);
    expect(env.wakeLocks).toHaveLength(1);
    expect(env.wakeLocks[0].enables).toBe(1);
    expect(env.calls.indexOf("unlock")).toBe(0);
    expect(env.calls.indexOf("wake")).toBeLessThan(env.calls.indexOf(`write:${HIIT_ACTIVE_KEY}`));
    expect(env.storedRun()?.id).toBe(run.id);
    expect(env.state().run).toBe(run);
    // The first cue is spoken inside the tap (iOS only speaks reliably then)
    expect(env.announcer.spoken).toEqual(["prepare:0"]);
  });

  it("refuses a second start while a session is live, and a session without a move", () => {
    const env = setup();
    expect(() => env.controller.start({ ...SETTINGS, moves: [] }, CATALOG)).toThrow(HiitControllerError);
    expect(env.announcer.unlocks).toBe(0);
    env.controller.start(SETTINGS, CATALOG);
    env.controller.pause();
    try {
      env.controller.start(SETTINGS, CATALOG);
      expect.unreachable();
    } catch (error) {
      expect((error as HiitControllerError).code).toBe("run_active");
    }
    expect(env.announcer.unlocks).toBe(1);
  });

  it("starts a new session after a finished one", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(15_000);
    env.controller.finish();
    const second = env.controller.start(SETTINGS, CATALOG);
    expect(second.id).toBe("hiit-id-2");
    expect(env.state().result).toBeNull();
    expect(env.position()).toBe(0);
  });
});

describe("tick", () => {
  it("recomputes the position from the clock, never from the number of ticks", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(1000);
    expect(env.position()).toBe(1000);
    // A frozen page: no timer ran for 10 s
    env.clock.jump(10_000);
    env.clock.advance(250);
    expect(env.position()).toBe(11_250);
    expect(env.state().now).toBe(T0 + 11_250);
  });

  it("survives a clock set back: never below the last heartbeat, then counts on from there", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(6000);
    env.clock.shiftWall(-3000);
    env.clock.advance(250);
    // Only the time since the last fold (heartbeat at 5 s) can be lost, never a negative or frozen clock
    expect(env.position()).toBe(HEARTBEAT_MS);
    env.clock.advance(1000);
    expect(env.position()).toBe(HEARTBEAT_MS + 1000);
    expect(env.storedRun()?.clock.runningSince).toBe(T0 + 3250);
  });

  it("keeps running when the formatter throws", () => {
    const env = setup();
    env.controller.setCueFormatter(() => {
      throw new Error("i18n bug");
    });
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(12_000);
    expect(env.position()).toBe(12_000);
    expect(env.announcer.spoken).toEqual([]);
  });

  it("speaks each phase once, with the next interval for the formatter", () => {
    const env = setup();
    const next: Array<string | null> = [];
    env.controller.setCueFormatter((event) => {
      if (event.kind !== "phase") return "fin";
      next.push(event.next?.kind ?? null);
      return `${event.interval.kind}:${event.interval.index}`;
    });
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(45_000);
    expect(env.announcer.spoken).toEqual(["prepare:0", "work:1", "rest:2", "work:3"]);
    expect(next).toEqual(["work", "rest", "work", "rest"]);
    expect(eventsOf(env.events, "phase")).toHaveLength(4);
  });

  it("lets the announcer beep for a cue the engine fails to say only when the session's own beeps are off", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(11_000);
    expect(env.announcer.spoken).toEqual(["prepare:0", "work:1"]);
    expect(env.announcer.options.map((options) => options.fallbackBeep)).toEqual([false, false]);
    env.controller.setCuePrefs(false, true, true);
    env.clock.advance(20_000);
    expect(env.announcer.spoken.at(-1)).toBe("rest:2");
    expect(env.announcer.options.at(-1)?.fallbackBeep).toBe(true);
  });

  it("vibrates on phase changes only when vibration is on", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(31_000);
    expect(env.vibrations).toEqual([[250], [120, 80, 120]]);
    env.controller.setCuePrefs(true, true, false);
    env.clock.advance(10_000);
    expect(env.vibrations).toHaveLength(2);
  });
});

describe("persistence", () => {
  it("stores a heartbeat every 5 s and whenever the page is hidden or unloaded", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(HEARTBEAT_MS - 250);
    expect(env.storedRun()?.lastAliveAt).toBe(T0);
    env.clock.advance(250);
    expect(env.storedRun()?.lastAliveAt).toBe(T0 + HEARTBEAT_MS);
    env.clock.advance(1100);
    env.lifecycle.emit("hidden");
    expect(env.storedRun()?.lastAliveAt).toBe(T0 + 6100);
    env.clock.advance(100);
    env.lifecycle.emit("pagehide");
    expect(env.storedRun()?.lastAliveAt).toBe(T0 + 6200);
  });

  it("reports a failed write without stopping the timer", () => {
    const env = setup();
    const setItem = env.memory.setItem;
    env.memory.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    env.controller.start(SETTINGS, CATALOG);
    expect(env.state().persistFailed).toBe(true);
    env.clock.advance(6000);
    expect(env.position()).toBe(6000);
    env.memory.setItem = setItem;
    env.clock.advance(5000);
    expect(env.state().persistFailed).toBe(false);
  });
});

describe("restore", () => {
  it("pauses a running session at its last heartbeat: the time after it is never counted", async () => {
    const memory = memoryStorage();
    const sessions = createFakeSessions();
    const browser = createFakeLockManager();
    const firstTab = browser.tab();
    const first = setup({ memory, sessions, locks: firstTab });
    first.controller.start(SETTINGS, CATALOG);
    first.clock.advance(7000);
    // The page is killed without a pagehide (its lock goes with it); the app opens again two minutes later
    firstTab.close();
    const second = setup({ memory, sessions, start: T0 + 120_000, locks: browser.tab() });
    // Taken back only once its lock is granted, a few ms later
    expect(second.controller.restore()).toBeNull();
    expect(second.state().restoring).toBe(true);
    await flushMicrotasks();
    expect(second.state().restoring).toBe(false);
    const run = second.state().run;
    expect(run?.status).toBe("paused");
    expect(run?.lastAliveAt).toBe(T0 + HEARTBEAT_MS);
    expect(second.position()).toBe(HEARTBEAT_MS);
    expect(second.state().recovered).toBe(true);
    expect(second.storedRun()?.status).toBe("paused");
    expect(second.announcer.spoken).toEqual([]);
    expect(second.wakeLocks).toHaveLength(0);
    // Idempotent (in-app navigation remounts the screen)
    expect(second.controller.restore()).toBe(run);

    second.controller.resume();
    expect(second.state().recovered).toBe(false);
    expect(second.wakeLocks[0].enables).toBe(1);
    expect(second.announcer.unlocks).toBe(1);
    second.clock.advance(6000);
    expect(second.position()).toBe(HEARTBEAT_MS + 6000);
    // The work cue at 10 s is fresh after the resume: announced once
    expect(second.announcer.spoken).toEqual(["work:1"]);
  });

  it("finishes and saves once a session whose end was reached before the last heartbeat", async () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    const started = startRun(SETTINGS, CATALOG, T0, "late");
    storage.writeActive(heartbeat(started, T0 + TOTAL_MS + 30_000));
    const env = setup({ memory, start: T0 + 600_000 });
    // Stored as running: taken back once its lock is granted, then completed
    expect(env.controller.restore()).toBeNull();
    await flushMicrotasks();
    const run = env.state().run;
    expect(run?.status).toBe("finished");
    expect(run?.endedAt).toBe(T0 + TOTAL_MS);
    expect(env.sessions.adds).toHaveLength(1);
    expect(env.storedRun()).toBeNull();
    expect(env.state().result?.summary.roundsCompleted).toBe(8);
    // Completed silently: the end was long ago
    expect(env.announcer.spoken).toEqual([]);
  });

  it("a stored running session ended before the reload is completed after the lock and emits finished once", async () => {
    const memory = memoryStorage();
    const browser = createFakeLockManager();
    createHiitStorage(() => memory).writeActive(heartbeat(startRun(SETTINGS, CATALOG, T0, "late"), T0 + TOTAL_MS + 30_000));
    const env = setup({ memory, locks: browser.tab(), start: T0 + 600_000 });
    expect(env.controller.restore()).toBeNull();
    expect(env.state().restoring).toBe(true);
    await flushMicrotasks();
    expect(env.state().restoring).toBe(false);
    expect(env.state().run?.status).toBe("finished");
    expect(env.state().run?.endedAt).toBe(T0 + TOTAL_MS);
    expect(env.state().recovered).toBe(false);
    expect(eventsOf(env.events, "finished")).toHaveLength(1);
    expect(env.sessions.adds).toHaveLength(1);
    expect(env.storedRun()).toBeNull();
    // Completed at once: this page owns no live session, so its lock is not kept
    expect(browser.held.size).toBe(0);
    // Idempotent: the same finished run, never completed twice
    expect(env.controller.restore()).toBe(env.state().run);
    await flushMicrotasks();
    expect(eventsOf(env.events, "finished")).toHaveLength(1);
    expect(env.sessions.adds).toHaveLength(1);
  });

  it("returns null without a stored session", () => {
    const env = setup();
    expect(env.controller.restore()).toBeNull();
    env.memory.data.set(HIIT_ACTIVE_KEY, "{broken");
    expect(env.controller.restore()).toBeNull();
    expect(env.state().run).toBeNull();
  });
});

describe("finish", () => {
  it("auto-saves once, pushes the history, clears the active key and releases the wake lock", () => {
    const env = setup();
    const run = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    const entry = env.controller.finish();
    expect(entry?.saveStatus).toBe("saved");
    expect(entry?.id).toBe(run.id);
    expect(env.controller.finish()).toBe(entry);
    env.clock.advance(10_000);
    expect(env.controller.finish()).toBe(entry);

    expect(env.sessions.adds).toHaveLength(1);
    const saved = env.sessions.adds[0];
    expect(saved.id).toBe(run.id);
    expect(saved.exercises).toHaveLength(1);
    expect(eventsOf(env.events, "finished")).toHaveLength(1);
    expect(eventsOf(env.events, "saved")).toEqual([{ type: "saved", sessionId: run.id, reason: "finish" }]);
    expect(env.storedRun()).toBeNull();
    expect(env.controller.history().map((item) => item.id)).toEqual([run.id]);
    expect(env.state().run?.status).toBe("finished");
    expect(env.state().result).toBe(entry);
    expect(env.wakeLocks[0].disables).toBe(1);
    expect(env.clock.pendingTimers()).toBe(0);
    expect(env.lifecycle.listeners()).toBe(0);
    expect(env.announcer.spoken.at(-1)).toBe("finished:true");
  });

  it("finishes automatically at the exact end and never twice when finish() races it", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    // The end passed while no tick ran; the finish tap comes 100 ms later
    env.clock.jump(TOTAL_MS + 100);
    const entry = env.controller.finish();
    expect(entry?.finishedAt).toBe(T0 + TOTAL_MS);
    expect(entry?.summary.completedPlan).toBe(true);
    env.clock.advance(1000);
    env.controller.finish();
    expect(env.sessions.adds).toHaveLength(1);
    expect(eventsOf(env.events, "finished")).toHaveLength(1);
    expect(env.announcer.spoken.filter((text) => text.startsWith("finished"))).toEqual(["finished:false"]);
  });

  it("never saves twice when a listener calls finish() while the finish is being saved", () => {
    const env = setup();
    const seen: Array<unknown> = [];
    env.controller.subscribe((event) => {
      if (event.type === "saved" || event.type === "finished") seen.push(env.controller.finish());
    });
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    const entry = env.controller.finish();
    expect(env.sessions.adds).toHaveLength(1);
    expect(eventsOf(env.events, "finished")).toHaveLength(1);
    // Inside the save the entry does not exist yet (null); once pushed, the same entry is returned
    expect(seen).toEqual([null, entry]);
  });

  it("finishes by itself when the plan ends, with the finish cue once", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(TOTAL_MS + 5000);
    expect(env.state().run?.status).toBe("finished");
    expect(env.state().run?.endedAt).toBe(T0 + TOTAL_MS);
    expect(env.sessions.adds).toHaveLength(1);
    expect(env.state().result?.summary.effortMs).toBe(160_000);
    expect(env.announcer.spoken.filter((text) => text.startsWith("finished"))).toEqual(["finished:false"]);
  });

  it("ends a paused session at its pause, not at the tap", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(20_000);
    env.controller.pause();
    env.clock.advance(300_000);
    const entry = env.controller.finish();
    expect(entry?.finishedAt).toBe(T0 + 20_000);
    expect(entry?.summary.effortMs).toBe(10_000);
  });

  it("does not save a session without effort, but keeps its summary", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(5000);
    const entry = env.controller.finish();
    expect(entry?.saveStatus).toBe("nothing_to_save");
    expect(env.sessions.adds).toHaveLength(0);
    expect(eventsOf(env.events, "saved")).toHaveLength(0);
    expect(env.storedRun()).toBeNull();
  });

  it("keeps the finished run when the save fails, and saves it once at the next restore", () => {
    const memory = memoryStorage();
    const sessions = createFakeSessions();
    sessions.failWrites = true;
    const first = setup({ memory, sessions });
    const run = first.controller.start(SETTINGS, CATALOG);
    first.clock.advance(60_000);
    expect(first.controller.finish()?.saveStatus).toBe("failed");
    expect(eventsOf(first.events, "save_failed")).toHaveLength(1);
    expect(first.storedRun()?.status).toBe("finished");

    sessions.failWrites = false;
    const second = setup({ memory, sessions, start: T0 + 3_600_000 });
    expect(second.controller.restore()?.id).toBe(run.id);
    expect(second.state().result?.saveStatus).toBe("saved");
    expect(sessions.stored.has(run.id)).toBe(true);
    expect(second.storedRun()).toBeNull();
    expect(second.controller.history()).toHaveLength(1);
    expect(second.controller.historyEntry(run.id)?.saveStatus).toBe("saved");
    // Never a second copy, even if the completion runs again
    const third = setup({ memory, sessions });
    third.storage.writeActive(second.state().run ?? run);
    third.controller.restore();
    expect(sessions.adds.filter((session) => session.id === run.id)).toHaveLength(2);
    expect(sessions.stored.size).toBe(1);
  });

  it("saves a failed session again from its history entry before a new start overwrites the active key", () => {
    const env = setup();
    env.sessions.failWrites = true;
    const failed = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    expect(env.controller.finish()?.saveStatus).toBe("failed");
    env.sessions.failWrites = false;
    env.controller.discard();
    const next = env.controller.start(SETTINGS, CATALOG);
    expect(env.sessions.stored.get(failed.id)?.exercises).toHaveLength(1);
    expect(env.controller.historyEntry(failed.id)?.saveStatus).toBe("saved");
    expect(eventsOf(env.events, "saved")).toEqual([{ type: "saved", sessionId: failed.id, reason: "retry" }]);
    expect(env.storedRun()?.id).toBe(next.id);
  });

  it("stores the calories of the estimator, never the weight", () => {
    const env = setup();
    env.controller.setCalorieEstimator((summary) => ({
      status: "estimated",
      reason: null,
      totalKcal: summary.effortMs / 1000,
      activeKcal: summary.effortMs / 2000,
      model: "compendium-hiit-v1",
    }));
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    const entry = env.controller.finish();
    // 40 s of effort at 60 s: work 10–30 s and 40–60 s
    expect(entry?.kcal).toEqual({ status: "estimated", reason: null, totalKcal: 40, activeKcal: 20, model: "compendium-hiit-v1" });
    const later = { status: "estimated" as const, reason: null, totalKcal: 31, activeKcal: 16, model: "compendium-hiit-v1" as const };
    expect(env.controller.recordCalories(entry?.id ?? "", later)).toBe(true);
    expect(env.controller.historyEntry(entry?.id ?? "")?.kcal).toEqual(later);
    expect(env.state().result?.kcal).toEqual(later);
  });
});

describe("next and previous", () => {
  it("jumps to the next interval and announces it", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(3000);
    env.controller.next();
    expect(env.position()).toBe(10_000);
    expect(env.announcer.spoken).toEqual(["prepare:0", "work:1"]);
    env.clock.advance(1000);
    expect(env.position()).toBe(11_000);
  });

  it("restarts the current interval after 2 s, otherwise goes back to the previous one", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(12_500);
    env.controller.previous();
    expect(env.position()).toBe(10_000);
    env.clock.advance(1000);
    env.controller.previous();
    expect(env.position()).toBe(0);
    // Going back re-lives plan time: the summary counts it twice (the effort was really made twice)
    env.clock.advance(15_000);
    const entry = env.controller.finish();
    expect(entry?.summary.effortMs).toBe(2500 + 1000 + 5000);
  });

  it("moves a paused session without announcing, and announces at the resume", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(2000);
    env.controller.pause();
    env.controller.next();
    expect(env.state().run?.status).toBe("paused");
    expect(env.position()).toBe(10_000);
    expect(env.announcer.spoken).toEqual(["prepare:0"]);
    env.clock.advance(5000);
    env.controller.resume();
    expect(env.announcer.spoken).toEqual(["prepare:0", "work:1"]);
    env.clock.advance(1000);
    expect(env.position()).toBe(11_000);
  });

  it("finishes from the last interval, without counting the skipped time", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(225_000);
    env.controller.next();
    const entry = env.state().result;
    expect(env.state().run?.status).toBe("finished");
    expect(entry?.finishedAt).toBe(T0 + 225_000);
    expect(entry?.summary.completedPlan).toBe(false);
    expect(entry?.summary.roundsCompleted).toBe(7);
    expect(env.sessions.adds).toHaveLength(1);
    expect(env.announcer.spoken.at(-1)).toBe("finished:true");
  });
});

describe("beeps", () => {
  it("schedules every beep of a session exactly once, at its exact time", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(TOTAL_MS + 2000);
    const audible = env.context().audible();
    const byTime = new Map<string, number>();
    for (const oscillator of audible) {
      const key = `${oscillator.hz}@${ms(oscillator.startAt ?? -1)}`;
      byTime.set(key, (byTime.get(key) ?? 0) + 1);
    }
    expect([...byTime.values()].every((count) => count === 1)).toBe(true);
    const countHz = (hz: number) => audible.filter((oscillator) => oscillator.hz === hz).length;
    expect(countHz(1320)).toBe(8);
    expect(countHz(784)).toBe(7);
    expect(countHz(587)).toBe(7);
    // 16 intervals × 3 pips, plus the first note of the finish arpeggio
    expect(countHz(880)).toBe(16 * 3 + 1);
    expect(countHz(1109)).toBe(1);
    const workTimes = audible.filter((oscillator) => oscillator.hz === 1320).map((oscillator) => ms(oscillator.startAt ?? -1));
    expect(workTimes).toEqual([10, 40, 70, 100, 130, 160, 190, 220].map((seconds) => seconds * 1000));
    const finishAt = audible.find((oscillator) => oscillator.hz === 1109)?.startAt ?? 0;
    expect(ms(finishAt)).toBe(TOTAL_MS + 180);
  });

  it("cancels the scheduled beeps on pause and schedules them again at the resume", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(5000);
    const pending = () => env.context().audible().filter((oscillator) => (oscillator.startAt ?? 0) > env.context().currentTime);
    expect(pending().length).toBeGreaterThan(0);
    env.controller.pause();
    expect(pending()).toEqual([]);
    env.clock.advance(10_000);
    env.controller.resume();
    const work = pending().filter((oscillator) => oscillator.hz === 1320);
    // Work 1 now starts 5 s after the resume (15 s + 5 s = 20 s on the audio clock)
    expect(ms(work[0].startAt ?? -1)).toBe(20_000);
  });

  it("cancels the scheduled beeps on a seek", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(1000);
    const before = env.context().oscillators.length;
    env.controller.next();
    const old = env.context().oscillators.slice(0, before);
    expect(old.filter((oscillator) => (oscillator.startAt ?? 0) > 1 && oscillator.output?.connected)).toEqual([]);
    const work = env.context().audible().filter((oscillator) => oscillator.hz === 1320);
    // The work tone of the interval jumped to plays now; the next ones follow every 30 s, up to 90 s ahead
    expect(work.map((oscillator) => ms(oscillator.startAt ?? -1))).toEqual([1000, 31_000, 61_000, 91_000]);
  });

  it("stops scheduling when the sound is turned off, and remembers the toggle", () => {
    const env = setup();
    env.memory.data.set(HIIT_SETTINGS_KEY, JSON.stringify(SETTINGS));
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(1000);
    env.controller.setCuePrefs(false, false, true);
    const now = env.context().currentTime;
    expect(env.context().audible().filter((oscillator) => (oscillator.startAt ?? 0) > now)).toEqual([]);
    const count = env.context().oscillators.length;
    env.clock.advance(40_000);
    expect(env.context().oscillators.length).toBe(count);
    expect(env.announcer.spoken).toEqual(["prepare:0"]);
    expect(env.state().run?.settings.sound).toBe(false);
    expect(env.storage.readSettings()).toMatchObject({ sound: false, voice: false, vibration: true });
    expect(env.storedRun()?.settings.sound).toBe(false);
  });

  it("keeps exact beeps while a hidden page (Android) ticks once a minute", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(5000);
    env.lifecycle.emit("hidden");
    // One tick a minute, at 65, 125, 185 and 245 s: never within the grace window of a phase change
    for (let tick = 0; tick < 4; tick++) {
      env.clock.jump(60_000 - 250);
      env.clock.advance(250);
    }
    const audible = env.context().audible();
    const work = audible.filter((oscillator) => oscillator.hz === 1320);
    expect(work.map((oscillator) => ms(oscillator.startAt ?? -1))).toEqual([10, 40, 70, 100, 130, 160, 190, 220].map((s) => s * 1000));
    expect(audible.filter((oscillator) => oscillator.hz === 1109).map((oscillator) => ms(oscillator.startAt ?? -1))).toEqual([240_180]);
    expect(LOOKAHEAD_MS).toBeGreaterThan(60_000);
    // Voice needs the main thread: every cue was stale when a throttled tick saw it, so nothing was spoken late
    expect(env.announcer.spoken).toEqual(["prepare:0"]);
    expect(env.state().run?.endedAt).toBe(T0 + TOTAL_MS);
    expect(env.sessions.adds).toHaveLength(1);
  });

  it("never plays a burst of stale cues after the page was suspended (iOS)", async () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(2000);
    env.lifecycle.emit("hidden");
    env.context().suspend("interrupted");
    const beforeHide = env.context().oscillators.length;
    const phasesBefore = eventsOf(env.events, "phase").length;
    env.clock.jump(60_000);
    env.lifecycle.emit("visible");
    await flushMicrotasks();
    env.clock.advance(250);

    expect(env.announcer.spoken).toEqual(["prepare:0"]);
    expect(env.vibrations).toEqual([]);
    expect(eventsOf(env.events, "phase")).toHaveLength(phasesBefore);
    // Every beep scheduled before the suspension for later is cancelled (it would now play late, all at once)
    const stale = env.context().oscillators.slice(0, beforeHide).filter((oscillator) => (oscillator.startAt ?? 0) > 2);
    expect(stale.length).toBeGreaterThan(0);
    expect(stale.every((oscillator) => oscillator.output?.connected === false)).toBe(true);
    // The new schedule follows the wall clock: plan 62.25 s now, the next pips at plan 67, 68, 69 s
    const now = env.context().currentTime;
    const fresh = env.context().audible().filter((oscillator) => (oscillator.startAt ?? 0) > now);
    expect(fresh.slice(0, 3).map((oscillator) => ms((oscillator.startAt ?? 0) - now))).toEqual([4750, 5750, 6750]);
    expect(env.position()).toBe(62_250);
  });

  it("does not replay the last pips when the session ended while the page was hidden", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(230_000);
    const spoken = env.announcer.spoken.length;
    env.lifecycle.emit("hidden");
    env.context().suspend();
    env.clock.jump(20_000);
    env.lifecycle.emit("visible");
    expect(env.state().run?.status).toBe("finished");
    expect(env.state().run?.endedAt).toBe(T0 + TOTAL_MS);
    expect(env.announcer.spoken).toHaveLength(spoken);
    expect(env.sessions.adds).toHaveLength(1);
  });
});

describe("discard", () => {
  it("abandons a live session without saving and releases everything", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(20_000);
    env.controller.discard();
    expect(env.state().run).toBeNull();
    expect(env.storedRun()).toBeNull();
    expect(env.sessions.adds).toHaveLength(0);
    expect(env.controller.history()).toEqual([]);
    expect(env.wakeLocks[0].disables).toBe(1);
    expect(env.clock.pendingTimers()).toBe(0);
    expect(env.lifecycle.listeners()).toBe(0);
    expect(env.context().audible().filter((oscillator) => (oscillator.startAt ?? 0) > env.context().currentTime)).toEqual([]);
  });

  it("only closes a finished session: what was saved stays saved", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    env.controller.finish();
    env.controller.discard();
    expect(env.state().run).toBeNull();
    expect(env.state().result).toBeNull();
    expect(env.sessions.stored.size).toBe(1);
    expect(env.controller.history()).toHaveLength(1);
  });
});

describe("wake lock", () => {
  it("is kept while paused and released at the finish", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.controller.pause();
    expect(env.wakeLocks[0].disables).toBe(0);
    expect(env.state().wakeLock).toBe("active");
    env.controller.resume();
    expect(env.wakeLocks).toHaveLength(1);
    env.controller.finish();
    expect(env.wakeLocks[0].disables).toBe(1);
    expect(env.state().wakeLock).toBe("inactive");
  });
});

describe("rating", () => {
  it("updates the saved session after the auto-save and asks for a sync", () => {
    const env = setup();
    const run = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    env.controller.finish();
    expect(env.controller.setRating(4)).toBe(true);
    expect(env.sessions.updates).toEqual([{ id: run.id, patch: { rating: 4, status: "completed" } }]);
    expect(env.sessions.stored.get(run.id)?.rating).toBe(4);
    expect(env.controller.historyEntry(run.id)?.rating).toBe(4);
    expect(env.state().run?.rating).toBe(4);
    expect(eventsOf(env.events, "saved").at(-1)).toEqual({ type: "saved", sessionId: run.id, reason: "rating" });
  });

  it("never saves again a session the sync removed locally: the feeling is pending, then sent by the remote rater", async () => {
    const env = setup();
    const run = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    env.controller.finish();
    // Uploaded, marked synced and purged by the sync
    env.sessions.stored.delete(run.id);
    expect(env.controller.setRating(5)).toBe(true);
    // A deleted workout would come back: no local copy is written again
    expect(env.sessions.adds).toHaveLength(1);
    expect(env.sessions.stored.has(run.id)).toBe(false);
    expect(env.controller.historyEntry(run.id)).toMatchObject({ rating: 5, ratingPending: true });

    const sent: Array<[string, number | null]> = [];
    env.controller.setRemoteRater(async (id, rating) => {
      sent.push([id, rating]);
      return "ok";
    });
    await flushMicrotasks();
    expect(sent).toEqual([[run.id, 5]]);
    expect(env.controller.historyEntry(run.id)?.ratingPending).toBeFalsy();
    expect(env.state().result?.ratingPending).toBeFalsy();
  });

  it("rates a history entry after a reload", () => {
    const memory = memoryStorage();
    const sessions = createFakeSessions();
    const first = setup({ memory, sessions });
    const run = first.controller.start(SETTINGS, CATALOG);
    first.clock.advance(60_000);
    first.controller.finish();
    const second = setup({ memory, sessions });
    expect(second.controller.setRating(3, run.id)).toBe(true);
    expect(sessions.stored.get(run.id)?.rating).toBe(3);
    expect(second.controller.historyEntry(run.id)?.rating).toBe(3);
    expect(second.controller.setRating(3, "hiit-unknown")).toBe(false);
  });

  it("rates another history entry without touching the session shown", () => {
    const env = setup();
    const first = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    env.controller.finish();
    const second = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    env.controller.finish();
    expect(env.controller.setRating(2, first.id)).toBe(true);
    expect(env.sessions.stored.get(first.id)?.rating).toBe(2);
    expect(env.state().run?.id).toBe(second.id);
    expect(env.state().run?.rating).toBeNull();
    expect(env.state().result?.rating).toBeNull();
  });

  it("clears an invalid rating and does nothing without a finished session", () => {
    const env = setup();
    expect(env.controller.setRating(4)).toBe(false);
    env.controller.start(SETTINGS, CATALOG);
    expect(env.controller.setRating(4)).toBe(false);
    env.clock.advance(60_000);
    env.controller.finish();
    env.controller.setRating(4);
    env.controller.setRating(7);
    expect(env.state().run?.rating).toBeNull();
    expect(env.sessions.stored.values().next().value?.rating).toBeNull();
  });
});

describe("tabs and windows", () => {
  it("start holds the lock of the run until the finish", async () => {
    const { browser, a } = twoTabs();
    const run = a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    expect(browser.held).toEqual(new Set([run.id]));
    a.clock.advance(20_000);
    a.controller.pause();
    expect(browser.held).toEqual(new Set([run.id]));
    a.controller.resume();
    a.clock.advance(40_000);
    a.controller.finish();
    expect(browser.held.size).toBe(0);
  });

  it("a lock granted after finish() or discard() is released", async () => {
    const browser = createFakeLockManager();
    const env = setup({ locks: browser.tab() });
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    // Finished before the answer to the lock request arrived
    env.controller.finish();
    await flushMicrotasks();
    expect(browser.held.size).toBe(0);
    env.controller.start(SETTINGS, CATALOG);
    env.controller.discard();
    await flushMicrotasks();
    expect(browser.held.size).toBe(0);
    // The next session gets its own lock
    const next = env.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    expect(browser.held).toEqual(new Set([next.id]));
  });

  it("restore() in a second tab reports elsewhere and leaves the stored copy untouched", async () => {
    const { browser, memory, a, b } = twoTabs();
    const run = a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    a.clock.advance(7000);
    const before = memory.data.get(HIIT_ACTIVE_KEY);
    expect(b.controller.restore()).toBeNull();
    expect(b.state().restoring).toBe(true);
    await flushMicrotasks();
    expect(b.state().restoring).toBe(false);
    expect(b.state().elsewhere).toEqual({ id: run.id, format: "tabata", startedAt: T0 });
    expect(b.state().run).toBeNull();
    expect(b.state().recovered).toBe(false);
    // Neither paused nor rewritten: tab A still runs it, with its lock
    expect(memory.data.get(HIIT_ACTIVE_KEY)).toBe(before);
    expect(b.calls.filter((call) => call.startsWith("write:"))).toEqual([]);
    expect(browser.held).toEqual(new Set([run.id]));
    expect(a.state().run?.status).toBe("running");
  });

  it("start() throws run_active while elsewhere, and while restore() is checking, before unlocking audio", async () => {
    const { a, b } = twoTabs();
    const run = a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    b.controller.restore();
    expect(errorCode(() => b.controller.start(SETTINGS, CATALOG))).toBe("run_active");
    await flushMicrotasks();
    expect(b.state().elsewhere?.id).toBe(run.id);
    expect(errorCode(() => b.controller.start(SETTINGS, CATALOG))).toBe("run_active");
    expect(b.announcer.unlocks).toBe(0);
    expect(b.wakeLocks).toHaveLength(0);
    expect(b.state().run).toBeNull();
    expect(b.storedRun()?.id).toBe(run.id);
  });

  it("restore() twice while checking asks for one lock", async () => {
    const memory = memoryStorage();
    const browser = createFakeLockManager();
    const a = setup({ memory, locks: browser.tab(), idPrefix: "a" });
    a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    const tab = browser.tab();
    const acquire = vi.fn(tab.acquire);
    const b = setup({ memory, locks: { acquire, held: tab.held }, idPrefix: "b" });
    // In-app navigation mounts the screen and the mini bar: both restore
    expect(b.controller.restore()).toBeNull();
    expect(b.controller.restore()).toBeNull();
    expect(acquire).toHaveBeenCalledTimes(1);
    await flushMicrotasks();
    expect(b.state().elsewhere).not.toBeNull();
    expect(acquire).toHaveBeenCalledTimes(1);
  });

  it("a stored run replaced while its lock was asked is looked at again", async () => {
    const { browser, memory, aLocks, a, b } = twoTabs();
    const first = a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    a.clock.advance(7000);
    // Tab A is killed: its lock goes with it, its session stays stored
    aLocks.close();
    expect(b.controller.restore()).toBeNull();
    // Before the answer, another window stores its own session, and holds its lock
    const other = startRun(SETTINGS, CATALOG, T0 + 60_000, "c-1");
    void browser.tab().acquire(other.id);
    createHiitStorage(() => memory).writeActive(other);
    // Two answers: the lock of the replaced session, then the lock of the new one
    await flushMicrotasks();
    await flushMicrotasks();
    expect(b.state().restoring).toBe(false);
    expect(b.state().elsewhere).toEqual({ id: other.id, format: "tabata", startedAt: T0 + 60_000 });
    expect(b.state().run).toBeNull();
    // The lock granted for the replaced session was given back
    expect(browser.held.has(first.id)).toBe(false);
    expect(browser.held).toEqual(new Set([other.id]));
    expect(b.storedRun()).toEqual(other);
  });

  it("a stored run finished while its lock was asked is completed, not recovered", async () => {
    const { sessions, browser, a, b } = twoTabs();
    const run = a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    a.clock.advance(60_000);
    expect(b.controller.restore()).toBeNull();
    // Meanwhile tab A finishes, but its save fails: its finished run stays stored for a retry
    sessions.failWrites = true;
    a.controller.finish();
    sessions.failWrites = false;
    expect(a.storedRun()?.status).toBe("finished");
    await flushMicrotasks();
    expect(b.state().restoring).toBe(false);
    expect(b.state().elsewhere).toBeNull();
    expect(b.state().run?.status).toBe("finished");
    expect(b.state().recovered).toBe(false);
    expect(b.state().result?.saveStatus).toBe("saved");
    expect(sessions.stored.has(run.id)).toBe(true);
    expect(eventsOf(b.events, "finished")).toHaveLength(1);
    expect(b.storedRun()).toBeNull();
    expect(browser.held.size).toBe(0);
  });

  it("discard() of a recovered run releases the lock and clears only its own key", async () => {
    const { browser, memory, aLocks, a, b } = twoTabs();
    const run = a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    a.clock.advance(7000);
    aLocks.close();
    b.controller.restore();
    await flushMicrotasks();
    expect(b.state().recovered).toBe(true);
    expect(browser.held).toEqual(new Set([run.id]));
    // Another window stored its own session meanwhile
    const other = startRun(SETTINGS, CATALOG, T0 + 60_000, "c-1");
    createHiitStorage(() => memory).writeActive(other);
    b.controller.discard();
    expect(browser.held.size).toBe(0);
    expect(b.state().run).toBeNull();
    expect(b.storedRun()).toEqual(other);
  });

  it("elsewhere is cleared when the owner tab closes and the page becomes visible", async () => {
    const { browser, aLocks, a, b } = twoTabs();
    const run = a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    a.clock.advance(7000);
    b.controller.restore();
    await flushMicrotasks();
    expect(b.state().elsewhere?.id).toBe(run.id);
    // Only the watch of the other tab: this page has no session of its own
    expect(b.lifecycle.listeners()).toBe(1);
    // Tab A is closed: no storage event, but its lock went with it
    aLocks.close();
    b.lifecycle.emit("visible");
    await flushMicrotasks();
    expect(b.state().elsewhere).toBeNull();
    expect(b.state().run?.id).toBe(run.id);
    expect(b.state().run?.status).toBe("paused");
    expect(b.state().run?.lastAliveAt).toBe(T0 + HEARTBEAT_MS);
    expect(b.state().recovered).toBe(true);
    expect(b.lifecycle.listeners()).toBe(0);
    expect(browser.held).toEqual(new Set([run.id]));
  });

  it("a visible event while the owner is still open keeps elsewhere, the same object", async () => {
    const { a, b } = twoTabs();
    a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    b.controller.restore();
    await flushMicrotasks();
    const shown = b.state().elsewhere;
    expect(shown).not.toBeNull();
    b.lifecycle.emit("hidden");
    b.lifecycle.emit("visible");
    await flushMicrotasks();
    // Same object: the store selectors stay stable
    expect(b.state().elsewhere).toBe(shown);
    expect(b.state().run).toBeNull();
    expect(b.state().restoring).toBe(false);
    expect(b.lifecycle.listeners()).toBe(1);
  });

  it("recheck() takes the session back once its tab is gone, and does nothing while this page runs one", async () => {
    const { browser, aLocks, a, b } = twoTabs();
    const run = a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    a.clock.advance(7000);
    b.controller.restore();
    await flushMicrotasks();
    const shown = b.state().elsewhere;
    // "Check again" while tab A still runs it: nothing changes
    b.controller.recheck();
    await flushMicrotasks();
    expect(b.state().elsewhere).toBe(shown);
    expect(b.state().run).toBeNull();
    aLocks.close();
    b.controller.recheck();
    expect(b.state().restoring).toBe(true);
    await flushMicrotasks();
    expect(b.state().elsewhere).toBeNull();
    expect(b.state().run?.status).toBe("paused");
    expect(b.state().recovered).toBe(true);
    expect(browser.held).toEqual(new Set([run.id]));
    b.controller.resume();
    b.controller.recheck();
    expect(b.state().restoring).toBe(false);
    await flushMicrotasks();
    expect(b.state().run?.status).toBe("running");
    expect(browser.held).toEqual(new Set([run.id]));
  });

  it("elsewhere follows the storage events: set when another tab starts, cleared when it finishes", async () => {
    const { a, b } = twoTabs();
    const run = a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    // The storage event reaches the other tabs only
    b.activeChanges.emit();
    expect(b.state().elsewhere).toEqual({ id: run.id, format: "tabata", startedAt: T0 });
    a.clock.advance(60_000);
    a.controller.finish();
    b.activeChanges.emit();
    expect(b.state().elsewhere).toBeNull();
    expect(b.lifecycle.listeners()).toBe(0);
    const next = b.controller.start(SETTINGS, CATALOG);
    expect(next.id).toBe("hiit-b-1");
    expect(b.storedRun()?.id).toBe(next.id);
  });

  it("elsewhere is cleared by the storage event when the owner discards", async () => {
    const { a, b } = twoTabs();
    a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    b.controller.restore();
    await flushMicrotasks();
    expect(b.state().elsewhere).not.toBeNull();
    a.controller.discard();
    b.activeChanges.emit();
    expect(b.state().elsewhere).toBeNull();
    expect(b.controller.start(SETTINGS, CATALOG).id).toBe("hiit-b-1");
  });

  it("start() never overwrites a live session stored by another tab", async () => {
    const { a, b } = twoTabs();
    const run = a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    a.clock.advance(7000);
    // Tab B was open before and has not looked at the stored session since (no restore(), no storage event)
    expect(errorCode(() => b.controller.start(SETTINGS, CATALOG))).toBe("run_active");
    expect(b.storedRun()?.id).toBe(run.id);
    expect(b.announcer.unlocks).toBe(0);
    expect(b.wakeLocks).toHaveLength(0);
    // The refused start looked at it: shown as running elsewhere
    await flushMicrotasks();
    expect(b.state().elsewhere?.id).toBe(run.id);
    expect(a.state().run?.status).toBe("running");
  });

  it("a start refused over a session whose tab is gone takes that session back", async () => {
    const { browser, aLocks, a, b } = twoTabs();
    const run = a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    a.clock.advance(7000);
    aLocks.close();
    expect(errorCode(() => b.controller.start(SETTINGS, CATALOG))).toBe("run_active");
    await flushMicrotasks();
    expect(b.state().run?.id).toBe(run.id);
    expect(b.state().run?.status).toBe("paused");
    expect(b.state().recovered).toBe(true);
    expect(browser.held).toEqual(new Set([run.id]));
  });

  it("restore() never takes back a live copy of a completed session", async () => {
    const { memory, sessions, browser, a, b } = twoTabs();
    const run = a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    a.clock.advance(30_000);
    a.controller.pause();
    const liveCopy = present(a.storedRun());
    a.controller.finish();
    const entry = a.controller.historyEntry(run.id);
    // The paused copy is stored again (its clearing failed, or a tab without Web Locks wrote it back)
    createHiitStorage(() => memory).writeActive(liveCopy);
    expect(b.controller.restore()).toBeNull();
    await flushMicrotasks();
    expect(b.state().run).toBeNull();
    expect(b.state().recovered).toBe(false);
    expect(b.state().elsewhere).toBeNull();
    expect(b.state().restoring).toBe(false);
    // The stale copy goes, its lock too; the session saved by tab A stays as it was
    expect(b.storedRun()).toBeNull();
    expect(browser.held.size).toBe(0);
    expect(sessions.adds).toHaveLength(1);
    expect(b.controller.historyEntry(run.id)).toEqual(entry);
    expect(eventsOf(b.events, "finished")).toHaveLength(0);
    expect(b.controller.start(SETTINGS, CATALOG).id).toBe("hiit-b-1");
  });

  it("a storage event drops a paused copy of a session completed in another tab", async () => {
    const { sessions, a, b, run, bLocks } = await staleCopy();
    expect(b.state().run?.status).toBe("paused");
    expect(b.state().recovered).toBe(true);
    a.clock.advance(40_000);
    a.controller.finish();
    b.activeChanges.emit();
    expect(b.state().run).toBeNull();
    expect(b.state().plan).toBeNull();
    expect(b.state().recovered).toBe(false);
    expect(b.state().elsewhere).toBeNull();
    expect(bLocks.released).toEqual([run.id]);
    expect(b.lifecycle.listeners()).toBe(0);
    expect(b.clock.pendingTimers()).toBe(0);
    // Nothing left to finish or save from this tab
    expect(b.controller.finish()).toBeNull();
    expect(sessions.adds).toHaveLength(1);
  });

  it("a storage event drops a paused copy another tab moved on from", async () => {
    const { a, b, run, bLocks } = await staleCopy();
    // Tab B resumes its copy a moment, then pauses it: its wake lock is kept while paused
    b.controller.resume();
    b.clock.advance(1000);
    b.controller.pause();
    a.activeChanges.emit();
    expect(b.wakeLocks[0].disables).toBe(0);
    // Tab A still runs the session: its next heartbeat is newer than B's pause
    a.clock.advance(5000);
    b.activeChanges.emit();
    expect(b.state().run).toBeNull();
    expect(b.state().recovered).toBe(false);
    expect(b.wakeLocks[0].disables).toBe(1);
    expect(b.state().wakeLock).toBe("inactive");
    expect(b.clock.pendingTimers()).toBe(0);
    expect(bLocks.released).toEqual([run.id]);
    // Shown as running elsewhere: only the watch of that tab listens to the page lifecycle
    expect(b.state().elsewhere?.id).toBe(run.id);
    expect(b.lifecycle.listeners()).toBe(1);
    expect(a.state().run?.status).toBe("running");
  });

  it("a storage event drops a paused copy whose session another tab finished, even when that save failed", async () => {
    const { sessions, a, b, run } = await staleCopy();
    sessions.failWrites = true;
    a.clock.advance(40_000);
    a.controller.finish();
    // The finished run stays stored for the retry of its save
    expect(b.storedRun()?.status).toBe("finished");
    b.activeChanges.emit();
    expect(b.state().run).toBeNull();
    expect(b.state().elsewhere).toBeNull();
    expect(b.storedRun()?.id).toBe(run.id);
  });

  it("a storage event keeps a paused copy when the stored one is older or another session", async () => {
    const { memory, a, b } = await staleCopy();
    // Tab B resumes its copy for 10 s, then pauses it: newer than what tab A writes next
    b.controller.resume();
    b.clock.advance(10_000);
    b.controller.pause();
    const paused = b.state().run;
    expect(paused?.lastAliveAt).toBe(T0 + 30_000);
    a.clock.advance(5000);
    expect(b.storedRun()?.lastAliveAt).toBe(T0 + 25_000);
    b.activeChanges.emit();
    expect(b.state().run).toBe(paused);
    expect(b.state().elsewhere).toBeNull();
    // Another window stores another session
    createHiitStorage(() => memory).writeActive(startRun(SETTINGS, CATALOG, T0 + 30_000, "c-1"));
    b.activeChanges.emit();
    expect(b.state().run).toBe(paused);
    expect(b.state().elsewhere).toBeNull();
  });

  it("a storage event is ignored while this page runs its session", async () => {
    const { a, b, run } = await staleCopy();
    b.controller.resume();
    // Tab A writes a newer heartbeat, then completes the session
    a.clock.advance(5000);
    b.activeChanges.emit();
    expect(b.state().run?.id).toBe(run.id);
    expect(b.state().run?.status).toBe("running");
    expect(b.state().elsewhere).toBeNull();
    a.clock.advance(40_000);
    a.controller.finish();
    b.activeChanges.emit();
    expect(b.state().run?.status).toBe("running");
    expect(b.state().elsewhere).toBeNull();
    expect(b.clock.pendingTimers()).toBe(1);
  });

  it("a take-back that throws releases its lock and takes nothing back", async () => {
    const memory = memoryStorage();
    const browser = createFakeLockManager();
    const aLocks = browser.tab();
    const a = setup({ memory, locks: aLocks, idPrefix: "a" });
    const run = a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    a.clock.advance(7000);
    aLocks.close();
    // The history cannot be read while the lock is granted (a broken storage)
    let broken = true;
    const b = setup({
      memory,
      locks: browser.tab(),
      idPrefix: "b",
      wrapStorage: (storage) => ({
        ...storage,
        findHistory: (id) => {
          if (broken) throw new Error("SecurityError");
          return storage.findHistory(id);
        },
      }),
    });
    expect(b.controller.restore()).toBeNull();
    await flushMicrotasks();
    expect(browser.held.size).toBe(0);
    expect(b.state().run).toBeNull();
    expect(b.state().restoring).toBe(false);
    expect(b.storedRun()?.status).toBe("running");
    // Once the storage works again, "Check again" takes it back
    broken = false;
    b.controller.recheck();
    await flushMicrotasks();
    expect(b.state().run?.status).toBe("paused");
    expect(browser.held).toEqual(new Set([run.id]));
  });

  it("a recovery that throws keeps neither the run nor its lock", async () => {
    const memory = memoryStorage();
    const browser = createFakeLockManager();
    const aLocks = browser.tab();
    const a = setup({ memory, locks: aLocks, idPrefix: "a" });
    a.controller.start(SETTINGS, CATALOG);
    await flushMicrotasks();
    a.clock.advance(7000);
    aLocks.close();
    // A stored copy the model cannot read (a storage that skipped the sanitizer): the recovery throws
    const b = setup({
      memory,
      locks: browser.tab(),
      idPrefix: "b",
      wrapStorage: (storage) => ({
        ...storage,
        readActive: () => {
          const stored = storage.readActive();
          return stored && ({ ...stored, clock: null } as unknown as HiitRun);
        },
      }),
    });
    expect(b.controller.restore()).toBeNull();
    await flushMicrotasks();
    expect(browser.held.size).toBe(0);
    expect(b.state().run).toBeNull();
    expect(b.state().recovered).toBe(false);
    expect(b.state().restoring).toBe(false);
  });

  it("dropping a stale copy resets persistFailed and releases everything", async () => {
    const { memory, a, b, run, bLocks } = await staleCopy();
    b.controller.resume();
    b.clock.advance(1000);
    // B's pause cannot be written (storage full)
    const setItem = memory.setItem;
    memory.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    b.controller.pause();
    memory.setItem = setItem;
    expect(b.state().persistFailed).toBe(true);
    a.clock.advance(40_000);
    a.controller.finish();
    b.activeChanges.emit();
    expect(b.state().run).toBeNull();
    expect(b.state().persistFailed).toBe(false);
    expect(b.wakeLocks[0].disables).toBe(1);
    expect(b.clock.pendingTimers()).toBe(0);
    expect(b.lifecycle.listeners()).toBe(0);
    expect(bLocks.released).toEqual([run.id]);
  });
});

describe("completed elsewhere", () => {
  it("a stale copy of a session completed in another tab is never saved again and never rewrites its history entry", async () => {
    const { sessions, a, b, run } = await staleCopy();
    // Tab B goes on with its copy while tab A finishes the session and rates it
    b.controller.resume();
    a.clock.advance(40_000);
    a.controller.finish();
    a.controller.setRating(4);
    const entry = present(a.controller.historyEntry(run.id));
    b.activeChanges.emit();
    b.clock.advance(80_000);
    expect(b.controller.finish()).toEqual(entry);
    expect(b.state().result).toEqual(entry);
    expect(b.controller.historyEntry(run.id)).toEqual(entry);
    expect(sessions.adds).toHaveLength(1);
    expect(sessions.stored.get(run.id)?.rating).toBe(4);
    expect(eventsOf(b.events, "saved")).toEqual([]);
    expect(eventsOf(b.events, "finished")).toEqual([{ type: "finished", entry }]);
    expect(b.storedRun()).toBeNull();
    expect(b.wakeLocks[0].disables).toBe(1);
  });

  it("a finished stored run whose history entry is saved is only cleared at restore", () => {
    const memory = memoryStorage();
    const sessions = createFakeSessions();
    const first = setup({ memory, sessions });
    const run = first.controller.start(SETTINGS, CATALOG);
    first.clock.advance(60_000);
    const entry = first.controller.finish();
    // The page died after the history was written, before the active key was cleared
    first.storage.writeActive(present(first.state().run));
    const second = setup({ memory, sessions, start: T0 + 3_600_000 });
    expect(second.controller.restore()?.id).toBe(run.id);
    expect(second.storedRun()).toBeNull();
    expect(sessions.adds).toHaveLength(1);
    // Neither the run nor the history entry is written again
    expect(second.calls.filter((call) => call.startsWith("write:"))).toEqual([]);
    expect(second.state().result).toEqual(entry);
    expect(second.controller.history()).toEqual([entry]);
    expect(eventsOf(second.events, "saved")).toEqual([]);
    expect(eventsOf(second.events, "finished")).toHaveLength(1);
  });

  it("discard() keeps the session another tab stored meanwhile", () => {
    const env = setup();
    env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(20_000);
    const other = startRun(SETTINGS, CATALOG, T0 + 10_000, "c-1");
    createHiitStorage(() => env.memory).writeActive(other);
    env.controller.discard();
    expect(env.state().run).toBeNull();
    expect(env.storedRun()).toEqual(other);
  });

  it("finish() keeps the session another tab stored meanwhile", () => {
    const env = setup();
    const run = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    env.controller.pause();
    // No heartbeat while paused: another window stores its session meanwhile
    const other = startRun(SETTINGS, CATALOG, T0 + 30_000, "c-1");
    createHiitStorage(() => env.memory).writeActive(other);
    const entry = env.controller.finish();
    expect(entry?.saveStatus).toBe("saved");
    expect(env.sessions.stored.has(run.id)).toBe(true);
    expect(env.storedRun()).toEqual(other);
  });

  it("a feeling changed from the history after a failed save is the one the retry saves, not the stored copy's", async () => {
    const memory = memoryStorage();
    const sessions = createFakeSessions();
    const first = setup({ memory, sessions });
    const run = first.controller.start(SETTINGS, CATALOG);
    first.clock.advance(60_000);
    sessions.failWrites = true;
    expect(first.controller.finish()?.saveStatus).toBe("failed");
    expect(first.controller.setRating(2)).toBe(true);
    // Later, from another page (the run is no longer in memory), the feeling is changed through the history
    const second = setup({ memory, sessions, idPrefix: "s", start: T0 + 600_000 });
    expect(second.controller.setRating(5, run.id)).toBe(true);
    // A reload while the storage is still full: the retry fails again and the stored copy (feeling 2) is completed again
    const third = setup({ memory, sessions, idPrefix: "t", start: T0 + 1_200_000 });
    third.controller.restore();
    await flushMicrotasks();
    expect(third.controller.historyEntry(run.id)).toMatchObject({ rating: 5, saveStatus: "failed" });
    sessions.failWrites = false;
    const fourth = setup({ memory, sessions, idPrefix: "f", start: T0 + 3_600_000 });
    fourth.controller.restore();
    await flushMicrotasks();
    expect(sessions.stored.get(run.id)?.rating).toBe(5);
    expect(fourth.controller.historyEntry(run.id)?.rating).toBe(5);
  });

  it("rating a session whose save failed keeps the session another tab stored meanwhile; the retry carries the feeling", () => {
    const memory = memoryStorage();
    const sessions = createFakeSessions();
    const env = setup({ memory, sessions });
    const run = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    sessions.failWrites = true;
    expect(env.controller.finish()?.saveStatus).toBe("failed");
    const other = startRun(SETTINGS, CATALOG, T0 + 30_000, "c-1");
    createHiitStorage(() => memory).writeActive(other);
    expect(env.controller.setRating(4)).toBe(true);
    expect(env.storedRun()).toEqual(other);
    expect(env.controller.historyEntry(run.id)?.rating).toBe(4);
    // The failed save is retried from the history entry, with the feeling
    sessions.failWrites = false;
    const next = setup({ memory, sessions, idPrefix: "n", start: T0 + 3_600_000 });
    next.controller.restore();
    expect(sessions.stored.get(run.id)?.rating).toBe(4);
    expect(next.storedRun()?.id).toBe(other.id);
  });
});

describe("pending feelings", () => {
  it("a pending feeling and its acknowledgement are announced, so a summary opened from the history reads them", async () => {
    const { env, run } = syncedSession();
    const remote = createDeferredRater();
    env.controller.setRemoteRater(remote.rater);
    env.events.length = 0;
    env.controller.setRating(3);
    expect(eventsOf(env.events, "history")).toEqual([{ type: "history", sessionId: run.id }]);
    remote.calls[0].answer("ok");
    await flushMicrotasks();
    expect(eventsOf(env.events, "history")).toHaveLength(2);
  });

  it("not_found clears pending and keeps the feeling local", async () => {
    const { env, run } = syncedSession();
    const remote = createDeferredRater();
    env.controller.setRemoteRater(remote.rater);
    expect(env.controller.setRating(5)).toBe(true);
    expect(remote.sent()).toEqual([[run.id, 5]]);
    remote.calls[0].answer("not_found");
    await flushMicrotasks();
    expect(env.controller.historyEntry(run.id)?.rating).toBe(5);
    expect(env.controller.historyEntry(run.id)).not.toHaveProperty("ratingPending");
    expect(env.sessions.adds).toHaveLength(1);
    // Never sent again
    env.controller.restore();
    env.controller.setRemoteRater(remote.rater);
    expect(remote.calls).toHaveLength(1);
  });

  it("failed keeps it pending; restore() and a new remote rater send it again", async () => {
    const { env, run } = syncedSession();
    const remote = createDeferredRater();
    env.controller.setRemoteRater(remote.rater);
    env.controller.setRating(3);
    remote.calls[0].answer("failed");
    await flushMicrotasks();
    expect(pendingOf(env, run.id)).toBe(true);
    // Never retried by time alone
    env.clock.advance(600_000);
    await flushMicrotasks();
    expect(remote.calls).toHaveLength(1);
    // The next restore() (a page load, the screen mounted again) sends it again
    env.controller.restore();
    expect(remote.sent()).toEqual([
      [run.id, 3],
      [run.id, 3],
    ]);
    remote.calls[1].answer("failed");
    await flushMicrotasks();
    expect(pendingOf(env, run.id)).toBe(true);
    // So does a new rater (signed in again, back online)
    const next = createDeferredRater();
    env.controller.setRemoteRater(next.rater);
    expect(next.sent()).toEqual([[run.id, 3]]);
    next.calls[0].answer("ok");
    await flushMicrotasks();
    expect(pendingOf(env, run.id)).toBeNull();
    expect(env.controller.historyEntry(run.id)?.rating).toBe(3);
  });

  it("a rater that throws or rejects counts as failed", async () => {
    const { env, run } = syncedSession();
    const throwing = vi.fn<HiitRemoteRater>(() => {
      throw new Error("rater bug");
    });
    env.controller.setRemoteRater(throwing);
    expect(env.controller.setRating(4)).toBe(true);
    await flushMicrotasks();
    expect(throwing).toHaveBeenCalledWith(run.id, 4);
    expect(pendingOf(env, run.id)).toBe(true);
    const rejecting = vi.fn<HiitRemoteRater>(() => Promise.reject(new Error("offline")));
    env.controller.setRemoteRater(rejecting);
    await flushMicrotasks();
    expect(rejecting).toHaveBeenCalledWith(run.id, 4);
    expect(pendingOf(env, run.id)).toBe(true);
    // Neither left a request in flight: the next rater sends it
    const working = vi.fn<HiitRemoteRater>(async () => "ok");
    env.controller.setRemoteRater(working);
    await flushMicrotasks();
    expect(working).toHaveBeenCalledTimes(1);
    expect(pendingOf(env, run.id)).toBeNull();
  });

  it("sends one request per session at a time, then the feeling changed meanwhile", async () => {
    const { env, run } = syncedSession();
    const remote = createDeferredRater();
    env.controller.setRemoteRater(remote.rater);
    env.controller.setRating(3);
    env.controller.setRating(4);
    env.controller.restore();
    expect(remote.sent()).toEqual([[run.id, 3]]);
    remote.calls[0].answer("ok");
    await flushMicrotasks();
    // Acknowledged for 3 only: 4 is sent now, and stays pending until it is acknowledged
    expect(remote.sent()).toEqual([
      [run.id, 3],
      [run.id, 4],
    ]);
    expect(pendingOf(env, run.id)).toBe(true);
    remote.calls[1].answer("ok");
    await flushMicrotasks();
    expect(pendingOf(env, run.id)).toBeNull();
    expect(env.controller.historyEntry(run.id)?.rating).toBe(4);
    expect(remote.calls).toHaveLength(2);
  });

  it("a feeling changed back to the value in flight is acknowledged by that request", async () => {
    const { env, run } = syncedSession();
    const remote = createDeferredRater();
    env.controller.setRemoteRater(remote.rater);
    env.controller.setRating(3);
    env.controller.setRating(4);
    env.controller.setRating(3);
    remote.calls[0].answer("ok");
    await flushMicrotasks();
    expect(remote.sent()).toEqual([[run.id, 3]]);
    expect(pendingOf(env, run.id)).toBeNull();
    expect(env.controller.historyEntry(run.id)?.rating).toBe(3);
  });

  it("sends nothing without a remote rater, and keeps the feeling pending", async () => {
    const { env, run } = syncedSession();
    const remote = createDeferredRater();
    env.controller.setRemoteRater(remote.rater);
    // Signed out
    env.controller.setRemoteRater(null);
    expect(env.controller.setRating(2)).toBe(true);
    env.controller.restore();
    env.controller.setRemoteRater("not a function" as unknown as HiitRemoteRater);
    await flushMicrotasks();
    expect(remote.calls).toHaveLength(0);
    expect(env.controller.historyEntry(run.id)).toMatchObject({ rating: 2, ratingPending: true });
  });

  it("a later feeling given with the local copy back clears ratingPending and updates the local copy", async () => {
    const { env, run, local } = syncedSession();
    expect(env.controller.setRating(5)).toBe(true);
    expect(pendingOf(env, run.id)).toBe(true);
    // The workout history brought the session back to this device
    env.sessions.stored.set(run.id, local);
    expect(env.controller.setRating(2)).toBe(true);
    expect(pendingOf(env, run.id)).toBeNull();
    expect(env.controller.historyEntry(run.id)?.rating).toBe(2);
    expect(env.sessions.stored.get(run.id)?.rating).toBe(2);
    expect(eventsOf(env.events, "saved").at(-1)).toEqual({ type: "saved", sessionId: run.id, reason: "rating" });
    const remote = createDeferredRater();
    env.controller.setRemoteRater(remote.rater);
    expect(remote.calls).toHaveLength(0);
  });

  it("publishes ratingPending on the summary shown, and its end when the answer arrives", async () => {
    const { env, run } = syncedSession();
    const remote = createDeferredRater();
    env.controller.setRemoteRater(remote.rater);
    env.controller.setRating(5);
    expect(env.state().result).toMatchObject({ id: run.id, rating: 5, ratingPending: true });
    remote.calls[0].answer("ok");
    await flushMicrotasks();
    expect(env.state().result?.id).toBe(run.id);
    expect(env.state().result?.rating).toBe(5);
    expect(env.state().result).not.toHaveProperty("ratingPending");
  });

  it("never marks pending the feeling of a session with nothing saved or whose save failed", async () => {
    const env = setup();
    const remote = createDeferredRater();
    env.controller.setRemoteRater(remote.rater);
    const short = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(5000);
    expect(env.controller.finish()?.saveStatus).toBe("nothing_to_save");
    expect(env.controller.setRating(4)).toBe(true);
    expect(pendingOf(env, short.id)).toBeNull();
    env.sessions.failWrites = true;
    const failed = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    expect(env.controller.finish()?.saveStatus).toBe("failed");
    expect(env.controller.setRating(3)).toBe(true);
    expect(pendingOf(env, failed.id)).toBeNull();
    // The feeling goes with the retry of the save instead
    expect(env.storedRun()?.rating).toBe(3);
    env.controller.restore();
    await flushMicrotasks();
    expect(remote.calls).toHaveLength(0);
  });
});

describe("forget session", () => {
  it("removes the history entry and the summary shown", () => {
    const env = setup();
    const run = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    env.controller.finish();
    env.controller.forgetSession(run.id);
    expect(env.controller.history()).toEqual([]);
    expect(env.controller.historyEntry(run.id)).toBeNull();
    expect(env.state().result).toBeNull();
    expect(env.state().run).toBeNull();
    expect(env.state().plan).toBeNull();
    // A feeling for it has nothing to go to
    expect(env.controller.setRating(4, run.id)).toBe(false);
  });

  it("clears a finished copy kept after a failed save, so restore() never saves it again", () => {
    const memory = memoryStorage();
    const sessions = createFakeSessions();
    sessions.failWrites = true;
    const first = setup({ memory, sessions });
    const run = first.controller.start(SETTINGS, CATALOG);
    first.clock.advance(60_000);
    expect(first.controller.finish()?.saveStatus).toBe("failed");
    expect(first.storedRun()?.status).toBe("finished");
    first.controller.forgetSession(run.id);
    expect(first.storedRun()).toBeNull();
    sessions.failWrites = false;
    const second = setup({ memory, sessions, start: T0 + 3_600_000 });
    expect(second.controller.restore()).toBeNull();
    // Only the failed attempt: nothing brings the deleted session back
    expect(sessions.adds).toHaveLength(1);
    expect(sessions.stored.has(run.id)).toBe(false);
    expect(second.controller.history()).toEqual([]);
  });

  it("leaves a live run and another session untouched", () => {
    const env = setup();
    const first = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    env.controller.finish();
    const second = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    const shown = env.controller.finish();
    env.controller.forgetSession(first.id);
    expect(env.controller.history().map((entry) => entry.id)).toEqual([second.id]);
    expect(env.state().result).toBe(shown);
    expect(env.state().run?.id).toBe(second.id);
    const live = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(20_000);
    env.controller.forgetSession(live.id);
    expect(env.state().run?.id).toBe(live.id);
    expect(env.state().run?.status).toBe("running");
    expect(env.storedRun()?.id).toBe(live.id);
    expect(env.controller.history().map((entry) => entry.id)).toEqual([second.id]);
  });

  it("does nothing for an empty or invalid id", () => {
    const env = setup();
    const run = env.controller.start(SETTINGS, CATALOG);
    env.clock.advance(60_000);
    env.controller.finish();
    const before = env.controller.history();
    const calls = env.calls.length;
    env.controller.forgetSession("");
    env.controller.forgetSession(undefined as unknown as string);
    expect(env.controller.history()).toEqual(before);
    expect(env.state().result?.id).toBe(run.id);
    expect(env.state().run?.id).toBe(run.id);
    expect(env.calls).toHaveLength(calls);
  });

  it("drops a pending feeling in flight for a forgotten session", async () => {
    const { env, run } = syncedSession();
    const remote = createDeferredRater();
    env.controller.setRemoteRater(remote.rater);
    env.controller.setRating(5);
    env.controller.forgetSession(run.id);
    remote.calls[0].answer("ok");
    await flushMicrotasks();
    expect(env.controller.historyEntry(run.id)).toBeNull();
    expect(env.controller.history()).toEqual([]);
    expect(env.state().result).toBeNull();
    env.controller.restore();
    expect(remote.calls).toHaveLength(1);
  });
});
