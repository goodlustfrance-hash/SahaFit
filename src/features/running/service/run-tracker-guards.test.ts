import { afterEach, describe, expect, it } from "vitest";
import { IDBFactory } from "fake-indexeddb";

import { createFailingRepository, createFakeClock, createFakeLocks, createRunner, createTrackerEnv, runConfig, T0, USER } from "./test-utils/fake-services";
import { ACQUISITION_HIDDEN_MAX_MS, ACQUISITION_MAX_MS } from "./run-tracker";

import type { RunRecord } from "../model/types";
import type { TrackerEnv } from "./test-utils/fake-services";

/** Guards of the run tracker: write retries, audio unlock on restore, one recording per browser, bounded acquisition, owner at start. */

const envs: TrackerEnv[] = [];

const newEnv = (options?: Parameters<typeof createTrackerEnv>[0]) => {
  const env = createTrackerEnv(options);
  envs.push(env);
  return env;
};

afterEach(() => {
  for (const env of envs.splice(0)) env.tracker.dispose();
});

const MINUTE = 60_000;

describe("run tracker: storage failure retries", () => {
  it("follows the retry schedule (1 s, 2 s, 5 s, 10 s, then 30 s) instead of rewriting the buffer at every fix", async () => {
    let control: ReturnType<typeof createFailingRepository>["control"] | null = null;
    let recordsWritten = 0;
    const env = newEnv({
      repository: (inner) => {
        const failing = createFailingRepository(inner);
        control = failing.control;
        const append = failing.repository.appendRecords;
        failing.repository.appendRecords = (id: string, records: RunRecord[], patch) => {
          recordsWritten += records.length;
          return append(id, records, patch);
        };
        return failing.repository;
      },
    });
    await env.tracker.prepare(runConfig(), USER);
    await env.tracker.start();
    const id = env.tracker.getSnapshot().sessionId as string;
    control!.failures = 1_000_000;
    control!.appendCalls = 0;
    recordsWritten = 0;

    // 10 minutes of quota errors at 1 fix per second
    const runner = createRunner(env.clock, env.location);
    await runner.move(600, 3);
    expect(env.tracker.getSnapshot().storage.state).toBe("quota");
    // 1 + 2 + 5 + 10 s, then every 30 s: about 24 attempts (it was one per fix: 700+ and 220 000 records rewritten)
    expect(control!.appendCalls).toBeGreaterThanOrEqual(20);
    expect(control!.appendCalls).toBeLessThanOrEqual(30);
    expect(recordsWritten).toBeLessThan(30 * 600);

    // The storage comes back: the next retry stores everything, in order, and the normal flushes resume
    control!.failures = 0;
    await env.clock.advance(30_000);
    await env.tracker.flush();
    const records = await env.repository.getRecords(id);
    expect(records.filter((record) => record.kind === "fix")).toHaveLength(600);
    expect(records.map((record) => record.seq)).toEqual(records.map((_, index) => index));
    expect(env.tracker.getSnapshot().storage).toMatchObject({ state: "ok", pendingRecords: 0 });
    control!.appendCalls = 0;
    await runner.move(30, 3);
    expect(control!.appendCalls).toBeGreaterThanOrEqual(1);
    await env.tracker.finish();
  });

  it("still writes events and explicit flushes at once while the retries wait", async () => {
    let control: ReturnType<typeof createFailingRepository>["control"] | null = null;
    const env = newEnv({
      repository: (inner) => {
        const failing = createFailingRepository(inner);
        control = failing.control;
        return failing.repository;
      },
    });
    await env.tracker.prepare(runConfig(), USER);
    await env.tracker.start();
    const id = env.tracker.getSnapshot().sessionId as string;
    const runner = createRunner(env.clock, env.location);
    control!.failures = 1;
    await runner.move(25, 3);
    // Failed once: a pause (user action) is written without waiting for the retry
    control!.appendCalls = 0;
    await env.tracker.pause();
    expect(control!.appendCalls).toBe(1);
    const records = await env.repository.getRecords(id);
    expect(records.some((record) => record.kind === "event" && record.type === "pause")).toBe(true);
    await env.tracker.finish();
  });
});

describe("run tracker: restore unlocks the audio", () => {
  it("calls announcer.unlock() synchronously, in the « Reprendre » gesture, like start()", async () => {
    const clock = createFakeClock();
    const locks = createFakeLocks();
    const first = newEnv({ clock, locks });
    await first.tracker.prepare(runConfig({}, { voice: true }), USER);
    await first.tracker.start();
    const id = first.tracker.getSnapshot().sessionId as string;
    await createRunner(clock, first.location).move(10, 3);
    await first.tracker.flush();
    first.tracker.dispose();

    const second = newEnv({ clock, locks, factory: first.factory });
    const restoring = second.tracker.restore(id);
    // Before any await: still inside the click handler
    expect(second.announcer.unlock).toHaveBeenCalledTimes(1);
    await restoring;
    expect(second.tracker.getSnapshot().phase).toBe("recording");
    await second.tracker.finish();
  });
});

describe("run tracker: one recording per browser (tabs and windows)", () => {
  it("refuses to prepare or start a second recording while another tab records a run of the same owner", async () => {
    const factory = new IDBFactory();
    const clock = createFakeClock();
    const locks = createFakeLocks();
    const tabA = newEnv({ factory, clock, locks });
    const tabB = newEnv({ factory, clock, locks });

    // Tab B prepares first (acquisition), then tab A starts recording
    await tabB.tracker.prepare(runConfig(), USER);
    await tabA.tracker.prepare(runConfig(), USER);
    await tabA.tracker.start();
    const runA = tabA.tracker.getSnapshot().sessionId as string;
    await createRunner(clock, tabA.location).move(10, 3);
    await tabA.tracker.flush();

    // Tab B's start is refused, and its GPS acquisition ends (a single watch on the device)
    await expect(tabB.tracker.start()).rejects.toMatchObject({ code: "run_active_elsewhere" });
    expect(tabB.tracker.getSnapshot().phase).toBe("idle");
    expect(tabB.location.isActive()).toBe(false);
    await expect(tabB.tracker.prepare(runConfig(), USER)).rejects.toMatchObject({ code: "run_active_elsewhere" });
    // A treadmill run starts no sensor before its start (same click): its start() is refused
    await tabB.tracker.prepare(runConfig({ mode: "treadmill" }), USER);
    await expect(tabB.tracker.start()).rejects.toMatchObject({ code: "run_active_elsewhere" });
    expect(tabB.tracker.getSnapshot().phase).toBe("idle");
    expect(tabB.location.isActive()).toBe(false);
    expect(tabB.location.watchesCreated).toBe(1);
    expect((await tabB.repository.findUnfinished(USER)).map((header) => header.id)).toEqual([runA]);

    // The first tab was never disturbed
    expect(tabA.tracker.getSnapshot().phase).toBe("recording");
    await tabA.tracker.finish();

    // Once the other tab finished, this one may record
    await tabB.tracker.prepare(runConfig(), USER);
    await tabB.tracker.start();
    expect(tabB.tracker.getSnapshot().phase).toBe("recording");
    await tabB.tracker.finish();
  });

  it("refuses to restore an older unfinished run while another tab records, and ignores other accounts' runs", async () => {
    const factory = new IDBFactory();
    const clock = createFakeClock();
    const locks = createFakeLocks();
    // An older run of USER was interrupted (page killed)
    const crashed = newEnv({ factory, clock, locks });
    await crashed.tracker.prepare(runConfig(), USER);
    await crashed.tracker.start();
    const oldRun = crashed.tracker.getSnapshot().sessionId as string;
    await crashed.tracker.flush();
    crashed.tracker.dispose();

    // Tab A records a guest run (started while signed out)
    const tabA = newEnv({ factory, clock, locks });
    await tabA.tracker.prepare(runConfig({ weightKg: null, weightSource: null }), null);
    await tabA.tracker.start();
    await tabA.tracker.flush();

    const tabB = newEnv({ factory, clock, locks });
    await expect(tabB.tracker.restore(oldRun)).rejects.toMatchObject({ code: "run_active_elsewhere" });
    expect(tabB.location.isActive()).toBe(false);
    // The refused restore released the lock of the old run: it can still be finished or restored later
    expect(locks.heldIds.has(oldRun)).toBe(false);
    await expect(tabB.tracker.prepare(runConfig(), USER)).rejects.toMatchObject({ code: "run_active_elsewhere" });

    // A guest run is shown to every account of the device: it blocks them all
    const other = newEnv({ factory, clock, locks });
    await expect(other.tracker.prepare(runConfig(), "user-b")).rejects.toMatchObject({ code: "run_active_elsewhere" });
    await tabA.tracker.finish();

    // The run of another account is never shown to this owner (the check follows the recovery banner's scope)
    await other.tracker.prepare(runConfig(), "user-b");
    await other.tracker.start();
    await other.tracker.flush();
    await tabB.tracker.restore(oldRun);
    expect(tabB.tracker.getSnapshot()).toMatchObject({ phase: "recording", sessionId: oldRun });
    await tabB.tracker.finish();
    await other.tracker.finish();
  });
});

describe("run tracker: bounded GPS acquisition", () => {
  it("stops the GPS by itself after ACQUISITION_MAX_MS without a start", async () => {
    const env = newEnv();
    await env.tracker.prepare(runConfig(), USER);
    expect(env.tracker.getSnapshot().acquisition.endsAt).toBe(T0 + ACQUISITION_MAX_MS);
    const runner = createRunner(env.clock, env.location);
    await runner.stand(60);
    // A new prepare() (the runner changed a setting) restarts the delay
    await env.tracker.prepare(runConfig(), USER);
    expect(env.tracker.getSnapshot().acquisition.endsAt).toBe(T0 + 60_000 + ACQUISITION_MAX_MS);
    await env.clock.advance(ACQUISITION_MAX_MS - 1_000);
    expect(env.tracker.getSnapshot().phase).toBe("acquiring");
    expect(env.location.isActive()).toBe(true);
    await env.clock.advance(1_000);
    expect(env.tracker.getSnapshot()).toMatchObject({ phase: "idle", sessionId: null, acquisition: { endsAt: null } });
    expect(env.location.isActive()).toBe(false);
    expect(await env.repository.findUnfinished(USER)).toEqual([]);
    // Nothing keeps running
    await env.clock.advance(60 * MINUTE);
    expect(env.location.watchesCreated).toBe(1);
  });

  it("stops it when the page stays hidden ACQUISITION_HIDDEN_MAX_MS, but not after a short look away", async () => {
    const env = newEnv();
    await env.tracker.prepare(runConfig(), USER);
    env.lifecycle.emit("hidden");
    await env.clock.advance(ACQUISITION_HIDDEN_MAX_MS - 10_000);
    env.lifecycle.emit("visible");
    await env.clock.advance(ACQUISITION_HIDDEN_MAX_MS);
    expect(env.tracker.getSnapshot().phase).toBe("acquiring");

    env.lifecycle.emit("hidden");
    env.lifecycle.emit("pagehide");
    await env.clock.advance(ACQUISITION_HIDDEN_MAX_MS);
    expect(env.tracker.getSnapshot().phase).toBe("idle");
    expect(env.location.isActive()).toBe(false);
    expect(env.lifecycle.listenerCount()).toBe(0);
  });

  it("the review scenario: 2 h of hidden/visible cycles after prepare() no longer keep the GPS on", async () => {
    const env = newEnv();
    await env.tracker.prepare(runConfig(), USER);
    const runner = createRunner(env.clock, env.location);
    for (let minute = 0; minute < 120; minute++) {
      if (minute % 10 === 0) env.lifecycle.emit("hidden");
      if (minute % 10 === 1) env.lifecycle.emit("visible");
      await runner.stand(1);
      await env.clock.advance(59_000);
    }
    expect(env.tracker.getSnapshot().phase).toBe("idle");
    expect(env.location.isActive()).toBe(false);
  });

  it("never ends a started run: the limits only apply before the start", async () => {
    const env = newEnv();
    await env.tracker.prepare(runConfig(), USER);
    await env.clock.advance(ACQUISITION_MAX_MS - 5_000);
    await env.tracker.start();
    expect(env.tracker.getSnapshot().acquisition.endsAt).toBeNull();
    env.lifecycle.emit("hidden");
    await env.clock.advance(3 * ACQUISITION_MAX_MS);
    env.lifecycle.emit("visible");
    expect(env.tracker.getSnapshot().phase).toBe("recording");
    expect(env.location.isActive()).toBe(true);
    await env.tracker.finish();
  });
});

describe("run tracker: owner of a run started after an account change", () => {
  it("records the run for the account the page resolves at start, without the weight of the previous account", async () => {
    let current: string | null | undefined = USER;
    const env = newEnv({ currentOwner: () => current });
    await env.tracker.prepare(runConfig({ weightKg: 82, weightSource: "profile" }), USER);
    // Client-side sign-out while the GPS is acquiring; someone else starts the run
    current = null;
    await env.tracker.start();
    const id = env.tracker.getSnapshot().sessionId as string;
    expect(env.tracker.getSnapshot().ownerId).toBeNull();
    await createRunner(env.clock, env.location).move(20, 3);
    await env.tracker.finish();
    const header = await env.repository.getSession(id);
    expect(header).toMatchObject({ ownerId: null, config: { weightKg: null, weightSource: null } });
    expect(header?.summary?.calories).toMatchObject({ status: "unavailable", reason: "no_weight", weightKg: null });
    expect(env.onFinished).toHaveBeenCalledWith(id, null);
  });

  it("keeps the prepared owner and weight when the account did not change or is not known yet", async () => {
    let current: string | null | undefined = undefined;
    const env = newEnv({ currentOwner: () => current });
    await env.tracker.prepare(runConfig({ weightKg: 82, weightSource: "profile" }), USER);
    await env.tracker.start();
    let id = env.tracker.getSnapshot().sessionId as string;
    await env.tracker.finish();
    expect(await env.repository.getSession(id)).toMatchObject({ ownerId: USER, config: { weightKg: 82 } });

    current = USER;
    await env.tracker.prepare(runConfig({ weightKg: 82, weightSource: "profile" }), USER);
    await env.tracker.start();
    id = env.tracker.getSnapshot().sessionId as string;
    await env.tracker.finish();
    expect(await env.repository.getSession(id)).toMatchObject({ ownerId: USER, config: { weightKg: 82 } });
  });

  it("gives a guest preparation to the account whose session answered before the start", async () => {
    let current: string | null | undefined = null;
    const env = newEnv({ currentOwner: () => current });
    // Session unreachable on first use: guest mode
    await env.tracker.prepare(runConfig({ weightKg: null, weightSource: null }), null);
    current = USER;
    await env.tracker.start();
    const id = env.tracker.getSnapshot().sessionId as string;
    await env.tracker.finish();
    expect((await env.repository.getSession(id))?.ownerId).toBe(USER);
    expect(env.onFinished).toHaveBeenCalledWith(id, USER);
  });
});
