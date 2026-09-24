import { describe, expect, it } from "vitest";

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
import type { HiitRunLocks } from "./hiit-run-lock";
import type { HiitEvent } from "./hiit-events";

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
  let ids = 0;
  const controller = createHiitController({
    clock,
    lifecycle,
    storage,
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
    newId: () => `id-${++ids}`,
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
