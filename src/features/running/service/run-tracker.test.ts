import { afterEach, describe, expect, it } from "vitest";
import { IDBFactory } from "fake-indexeddb";

import { buildSyncPayload, RunSyncBuildError } from "../sync/build-sync-payload";
import { replay } from "../model/track-engine";
import {
  createFailingRepository,
  createFakeClock,
  createFakeLocks,
  createRunner,
  createTrackerEnv,
  fixAt,
  runConfig,
  USER,
} from "./test-utils/fake-services";

import type { RunEventRecord, RunRecord, RunStepRecord } from "../model/types";
import type { TrackerEnv } from "./test-utils/fake-services";

const envs: TrackerEnv[] = [];

const newEnv = (options?: Parameters<typeof createTrackerEnv>[0]) => {
  const env = createTrackerEnv(options);
  envs.push(env);
  return env;
};

afterEach(() => {
  for (const env of envs.splice(0)) env.tracker.dispose();
});

const events = (records: RunRecord[]) => records.filter((record): record is RunEventRecord => record.kind === "event");
const eventTypes = (records: RunRecord[]) => events(records).map((event) => event.type);
const stepSamples = (records: RunRecord[]) => records.filter((record): record is RunStepRecord => record.kind === "steps");
const seqs = (records: RunRecord[]) => records.map((record) => record.seq);
const contiguous = (records: RunRecord[]) => records.map((_, index) => index);

async function startRun(env: TrackerEnv, config = runConfig(), options?: Parameters<TrackerEnv["tracker"]["start"]>[0]) {
  await env.tracker.prepare(config, USER);
  await env.tracker.start(options);
  const id = env.tracker.getSnapshot().sessionId;
  if (!id) throw new Error("no session");
  return id;
}

describe("run tracker: records", () => {
  it("persists start, pause, resume, lap and finish with the fixes in between; pre-start fixes are not stored", async () => {
    const env = newEnv();
    const { tracker, clock, location, repository } = env;
    await tracker.prepare(runConfig(), USER);
    expect(tracker.getSnapshot().phase).toBe("acquiring");
    const runner = createRunner(clock, location);
    await runner.stand(3);
    await clock.advance(1_000);
    expect(tracker.getSnapshot().acquisition).toEqual({ stableFixes: 3, ready: true });
    expect(tracker.getSnapshot().signal.signal).toBe("good");

    await tracker.start();
    const id = tracker.getSnapshot().sessionId as string;
    expect(env.announcer.unlock).toHaveBeenCalledTimes(1);
    expect(env.wakeLock.enable).toHaveBeenCalled();
    await runner.move(30, 3);
    await tracker.pause();
    await runner.move(10, 3);
    await tracker.resume();
    await runner.move(20, 3);
    await tracker.lap();
    await runner.move(5, 3);
    expect(await tracker.finish()).toBe(id);

    const records = await repository.getRecords(id);
    expect(seqs(records)).toEqual(contiguous(records));
    expect(records[0]).toMatchObject({ kind: "event", type: "start", seq: 0 });
    expect(eventTypes(records)).toEqual(["start", "pause", "resume", "lap", "finish"]);
    expect(records.filter((record) => record.kind === "fix")).toHaveLength(65);

    const header = await repository.getSession(id);
    expect(header).toMatchObject({ id, ownerId: USER, status: "finished", nextSeq: records.length, revision: 1, syncedRevision: 0 });
    expect(header?.summary?.status).toBe("finished");
    // The stored log gives exactly the numbers shown live
    const replayed = replay(records, runConfig());
    expect(replayed.summary.distanceM).toBeCloseTo(tracker.getSnapshot().summary?.distanceM ?? -1, 9);
    expect(replayed.summary.activeMs).toBe(tracker.getSnapshot().summary?.activeMs);
    // 55 s at 3 m/s while recording; the 30 m walked while paused are not counted
    expect(replayed.summary.distanceM).toBeGreaterThan(130);
    expect(replayed.summary.distanceM).toBeLessThanOrEqual(165);
    expect(replayed.summary.pausedMs).toBe(10_000);
    expect(buildSyncPayload(header!, records).status).toBe("finished");

    expect(tracker.getSnapshot().phase).toBe("finished");
    expect(env.onFinished).toHaveBeenCalledWith(id, USER);
    expect(env.wakeLock.disable).toHaveBeenCalled();
  });

  it("writes hidden and visible events and flushes when the page is hidden", async () => {
    const env = newEnv();
    const id = await startRun(env);
    const runner = createRunner(env.clock, env.location);
    await runner.move(3, 3);
    env.lifecycle.emit("hidden");
    env.lifecycle.emit("pagehide");
    await env.tracker.flush();
    let records = await env.repository.getRecords(id);
    expect(eventTypes(records)).toEqual(["start", "hidden"]);
    // Everything received so far is stored at once, not after RECORD_FLUSH_MS
    expect(records.filter((record) => record.kind === "fix")).toHaveLength(3);
    env.lifecycle.emit("visible");
    await env.tracker.flush();
    records = await env.repository.getRecords(id);
    expect(eventTypes(records)).toEqual(["start", "hidden", "visible"]);
    await env.tracker.finish();
    expect((await env.repository.getSession(id))?.summary?.quality.hiddenCount).toBe(1);
  });
});

describe("run tracker: one session, one watch", () => {
  it("never creates a second session or a second watch when components re-subscribe or prepare again", async () => {
    const env = newEnv();
    const { tracker, location } = env;
    const unsubscribe = tracker.subscribe(() => undefined);
    await tracker.prepare(runConfig(), USER);
    unsubscribe();
    const again = tracker.subscribe(() => undefined);
    await tracker.prepare(runConfig(), USER);
    expect(location.watchesCreated).toBe(1);

    await tracker.start();
    const id = tracker.getSnapshot().sessionId;
    again();
    tracker.subscribe(() => undefined)();
    const snapshot = tracker.getSnapshot();
    expect(tracker.getSnapshot()).toBe(snapshot);

    await expect(tracker.start()).rejects.toMatchObject({ code: "run_active" });
    await expect(tracker.prepare(runConfig(), USER)).rejects.toMatchObject({ code: "run_active" });
    await expect(tracker.restore(crypto.randomUUID())).rejects.toMatchObject({ code: "run_active" });
    expect(location.watchesCreated).toBe(1);
    expect((await env.repository.listSessions(USER)).map((header) => header.id)).toEqual([id]);
  });

  it("stops the watch at the finish: no tracking after the end, even from a late callback", async () => {
    const env = newEnv();
    const id = await startRun(env, runConfig({}, { countSteps: true }), { motionPermission: "granted" });
    const runner = createRunner(env.clock, env.location);
    await runner.move(5, 3);
    await env.tracker.finish();
    expect(env.location.isActive()).toBe(false);
    expect(env.steps.running).toBe(false);
    const stored = await env.repository.getRecords(id);

    env.location.lastListener?.onFix(fixAt(env.clock.now() + 1_000, 500, 3));
    await env.clock.advance(30_000);
    await env.tracker.flush();
    expect(await env.repository.getRecords(id)).toEqual(stored);
    expect(env.lifecycle.listenerCount()).toBe(0);
  });

  it("ignores GPS entirely for a treadmill run", async () => {
    const env = newEnv();
    await env.tracker.prepare(runConfig({ mode: "treadmill" }), USER);
    expect(env.tracker.getSnapshot().phase).toBe("preparing");
    await env.tracker.start();
    expect(env.location.watchesCreated).toBe(0);
    expect(env.tracker.getSnapshot().signal.signal).toBe("idle");
    await env.tracker.finish();
  });
});

describe("run tracker: restore after a reload", () => {
  it("keeps the id, records the interruption as a gap and never invents distance across it", async () => {
    const factory = new IDBFactory();
    const clock = createFakeClock();
    const locks = createFakeLocks();
    const first = newEnv({ factory, clock, locks });
    const id = await startRun(first);
    const runnerA = createRunner(clock, first.location);
    await runnerA.move(60, 3);
    await first.tracker.flush();
    const before = replay(await first.repository.getRecords(id), runConfig()).summary;
    const lastSeenAt = (await first.repository.getSession(id))?.lastRecordAt;
    // The page is killed: nothing else is written, the lock goes with the page
    first.tracker.dispose();
    await clock.advance(90_000);

    const second = newEnv({ factory, clock, locks });
    expect((await second.repository.findUnfinished(USER)).map((header) => header.id)).toEqual([id]);
    await second.tracker.restore(id);
    expect(second.tracker.getSnapshot()).toMatchObject({ sessionId: id, phase: "recording" });
    expect(second.location.isActive()).toBe(true);

    // The runner is now 300 m further: that straight line must not be counted
    const runnerB = createRunner(clock, second.location, runnerA.y + 300);
    await runnerB.move(30, 3);
    await second.tracker.finish();

    const records = await second.repository.getRecords(id);
    expect(seqs(records)).toEqual(contiguous(records));
    const restore = events(records).find((event) => event.type === "restore");
    expect(restore?.data).toEqual({ lastSeenAt });
    const header = await second.repository.getSession(id);
    const summary = header?.summary;
    expect(summary?.gaps).toContainEqual(expect.objectContaining({ reason: "app_interrupted", from: lastSeenAt, to: restore?.at }));
    expect(summary?.quality.flags).toContain("recovered");
    expect(summary?.distanceM).toBeGreaterThan(before.distanceM + 60);
    expect(summary?.distanceM).toBeLessThan(before.distanceM + 115);
    expect(await second.repository.listSessions(USER)).toHaveLength(1);
    expect(second.onFinished).toHaveBeenCalledWith(id, USER);
  });

  it("refuses a run recorded by another tab, and announces nothing stale after a restore", async () => {
    const factory = new IDBFactory();
    const clock = createFakeClock();
    const locks = createFakeLocks();
    const first = newEnv({ factory, clock, locks });
    const spoken: string[] = [];
    first.tracker.setAnnouncementFormatter((event) => {
      spoken.push(event.kind);
      return event.kind;
    });
    const id = await startRun(first);
    await createRunner(clock, first.location).move(5, 3);
    await first.tracker.lap();
    await clock.advance(1_000);
    expect(spoken).toEqual(["lap"]);
    await first.tracker.flush();

    const other = newEnv({ factory, clock, locks });
    await expect(other.tracker.restore(id)).rejects.toMatchObject({ code: "run_active_elsewhere" });
    await expect(other.tracker.discard(id)).rejects.toMatchObject({ code: "run_active_elsewhere" });

    first.tracker.dispose();
    const second = newEnv({ factory, clock, locks });
    second.tracker.setAnnouncementFormatter((event) => {
      spoken.push(event.kind);
      return event.kind;
    });
    await second.tracker.restore(id);
    await clock.advance(5_000);
    expect(spoken).toEqual(["lap"]);
    await second.tracker.finish();
  });

  it("finishes an unfinished run at its last record with data.recovered", async () => {
    const factory = new IDBFactory();
    const clock = createFakeClock();
    const locks = createFakeLocks();
    const first = newEnv({ factory, clock, locks });
    const id = await startRun(first);
    await createRunner(clock, first.location).move(20, 3);
    await first.tracker.flush();
    const lastRecordAt = (await first.repository.getSession(id))?.lastRecordAt;
    first.tracker.dispose();
    await clock.advance(3_600_000);

    const second = newEnv({ factory, clock, locks });
    await second.tracker.finishRecovered(id);
    const records = await second.repository.getRecords(id);
    expect(records[records.length - 1]).toMatchObject({ kind: "event", type: "finish", at: lastRecordAt, data: { recovered: true } });
    const header = await second.repository.getSession(id);
    expect(header?.status).toBe("finished");
    expect(header?.summary?.endedAt).toBe(lastRecordAt);
    expect(header?.summary?.quality.flags).toContain("recovered");
    expect(buildSyncPayload(header!, records).id).toBe(id);
    expect(second.onFinished).toHaveBeenCalledWith(id, USER);
    expect(second.tracker.getSnapshot().phase).toBe("idle");
  });

  it("discards an unfinished run", async () => {
    const factory = new IDBFactory();
    const clock = createFakeClock();
    const locks = createFakeLocks();
    const first = newEnv({ factory, clock, locks });
    const id = await startRun(first);
    await first.tracker.flush();
    first.tracker.dispose();
    const second = newEnv({ factory, clock, locks });
    await second.tracker.discard(id);
    expect(await second.repository.getSession(id)).toBeNull();
    expect(await second.repository.getRecords(id)).toEqual([]);
  });
});

describe("run tracker: storage failures", () => {
  it("keeps the records in memory, shows the problem and retries until they are stored", async () => {
    let control: ReturnType<typeof createFailingRepository>["control"] | null = null;
    const env = newEnv({
      repository: (inner) => {
        const failing = createFailingRepository(inner);
        control = failing.control;
        return failing.repository;
      },
    });
    const id = await startRun(env);
    const runner = createRunner(env.clock, env.location);
    await runner.move(3, 3);
    await env.tracker.flush();

    control!.failures = 2;
    env.location.emit(fixAt(env.clock.now() + 100, runner.y + 0.3, 3));
    expect(await env.tracker.flush()).toBe(false);
    expect(env.tracker.getSnapshot().storage).toMatchObject({ state: "quota", pendingRecords: 1 });
    expect(env.tracker.getSnapshot().error).toBe("storage");

    // More positions arrive while the storage refuses; the retries (1 s, then 2 s) finally succeed
    await runner.move(4, 3);
    await env.tracker.flush();
    const records = await env.repository.getRecords(id);
    expect(seqs(records)).toEqual(contiguous(records));
    expect(records.filter((record) => record.kind === "fix")).toHaveLength(3 + 1 + 4);
    expect(env.tracker.getSnapshot().storage).toMatchObject({ state: "ok", pendingRecords: 0 });
    expect(env.tracker.getSnapshot().error).toBeNull();
    await env.tracker.finish();
  });

  it("marks the header finished only in the write that stores the finish event", async () => {
    let control: ReturnType<typeof createFailingRepository>["control"] | null = null;
    const env = newEnv({
      repository: (inner) => {
        const failing = createFailingRepository(inner);
        control = failing.control;
        return failing.repository;
      },
    });
    const id = await startRun(env);
    await createRunner(env.clock, env.location).move(10, 3);
    control!.failWhen = (records) => records.some((record) => record.kind === "event" && record.type === "finish");

    await expect(env.tracker.finish()).rejects.toMatchObject({ code: "storage" });
    expect(env.tracker.getSnapshot().phase).toBe("finishing");
    expect(env.location.isActive()).toBe(false);
    const header = await env.repository.getSession(id);
    const records = await env.repository.getRecords(id);
    expect(header?.status).not.toBe("finished");
    expect(eventTypes(records)).not.toContain("finish");
    expect(() => buildSyncPayload(header!, records)).toThrow(RunSyncBuildError);
    expect(env.onFinished).not.toHaveBeenCalled();

    control!.failWhen = null;
    await env.clock.advance(1_000);
    await env.tracker.flush();
    const stored = await env.repository.getSession(id);
    const storedRecords = await env.repository.getRecords(id);
    expect(stored?.status).toBe("finished");
    expect(eventTypes(storedRecords).at(-1)).toBe("finish");
    expect(env.tracker.getSnapshot().phase).toBe("finished");
    expect(env.onFinished).toHaveBeenCalledTimes(1);
    expect(buildSyncPayload(stored!, storedRecords).status).toBe("finished");
    // finish() again is harmless and returns the same id
    expect(await env.tracker.finish()).toBe(id);
  });
});

describe("run tracker: automatic pause", () => {
  it("writes auto_pause and auto_resume with data.since and announces them", async () => {
    const env = newEnv();
    env.tracker.setAnnouncementFormatter((event) => `text:${event.kind}`);
    const id = await startRun(env, runConfig({}, { autoPause: true }));
    const runner = createRunner(env.clock, env.location);
    await runner.move(20, 3);
    const stopAt = env.clock.now() + 1_000;
    await runner.stand(15);
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    expect(env.tracker.getSnapshot().summary?.pauseKind).toBe("auto");
    const departAt = env.clock.now() + 1_000;
    await runner.move(10, 3);
    expect(env.tracker.getSnapshot().phase).toBe("recording");
    await env.tracker.finish();

    const records = await env.repository.getRecords(id);
    const auto = events(records).filter((event) => event.type === "auto_pause" || event.type === "auto_resume");
    expect(auto.map((event) => [event.type, event.data?.since])).toEqual([
      ["auto_pause", stopAt],
      ["auto_resume", departAt],
    ]);
    const texts = env.announcer.announce.mock.calls.map((call) => call[0]);
    expect(texts).toEqual(["text:auto_pause", "text:auto_resume"]);
    const summary = (await env.repository.getSession(id))?.summary;
    expect(summary?.pausedMs).toBe(departAt - stopAt);
  });

  it("never resumes a manual pause automatically", async () => {
    const env = newEnv();
    const id = await startRun(env, runConfig({}, { autoPause: true }));
    const runner = createRunner(env.clock, env.location);
    await runner.move(5, 3);
    await env.tracker.pause();
    await runner.move(10, 3);
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    await env.tracker.finish();
    expect(eventTypes(await env.repository.getRecords(id))).toEqual(["start", "pause", "finish"]);
  });
});

describe("run tracker: steps", () => {
  it("starts with a baseline, samples every 5 s, before a pause and after a resume, and never counts paused steps", async () => {
    const env = newEnv();
    const startAt = env.clock.now();
    const id = await startRun(env, runConfig({}, { countSteps: true }), { motionPermission: "granted" });
    expect(env.steps.starts).toBe(1);
    const walk = async (seconds: number) => {
      for (let i = 0; i < seconds; i++) {
        await env.clock.advance(1_000);
        env.steps.step(2, env.clock.now());
      }
    };
    await walk(12);
    await env.tracker.pause();
    await walk(5);
    await env.tracker.resume();
    await walk(5);
    await env.tracker.finish();

    const records = await env.repository.getRecords(id);
    const samples = stepSamples(records);
    expect(samples[0]).toMatchObject({ baseline: true, total: 0, at: startAt, source: "motion" });
    expect(samples.slice(1).every((sample) => !sample.baseline)).toBe(true);
    const summary = (await env.repository.getSession(id))?.summary;
    // 24 steps before the pause, 10 after the resume; the 10 steps taken while paused are not counted
    expect(summary?.steps).toMatchObject({ source: "motion", status: "estimated", count: 34 });
    expect(eventTypes(records)).toEqual(["start", "pause", "resume", "finish"]);
  });

  it("restarts the provider after a restore with a new baseline", async () => {
    const factory = new IDBFactory();
    const clock = createFakeClock();
    const locks = createFakeLocks();
    const first = newEnv({ factory, clock, locks });
    const id = await startRun(first, runConfig({}, { countSteps: true }), { motionPermission: "granted" });
    for (let i = 0; i < 6; i++) {
      await clock.advance(1_000);
      first.steps.step(2, clock.now());
    }
    await first.tracker.flush();
    first.tracker.dispose();
    await clock.advance(20_000);

    const second = newEnv({ factory, clock, locks });
    await second.tracker.restore(id, { motionPermission: "granted" });
    const restoredAt = clock.now();
    expect(second.steps.starts).toBe(1);
    for (let i = 0; i < 6; i++) {
      await clock.advance(1_000);
      second.steps.step(2, clock.now());
    }
    await second.tracker.finish();
    const samples = stepSamples(await second.repository.getRecords(id));
    const afterRestore = samples.filter((sample) => sample.at >= restoredAt);
    expect(afterRestore[0]).toMatchObject({ baseline: true, total: 0, at: restoredAt });
    const summary = (await second.repository.getSession(id))?.summary;
    // 8 steps sampled before the crash (the 4 taken after the last sample are lost with the page), 12 after the restore
    expect(summary?.steps.count).toBe(20);
  });

  it("asks for the motion permission when the platform needs it, and shows unavailable without data", async () => {
    const env = newEnv();
    await env.tracker.prepare(runConfig({}, { countSteps: true }), USER);
    await env.tracker.start({ motionPermission: "denied" });
    expect(env.tracker.getSnapshot().steps.state).toBe("denied");
    expect(env.steps.starts).toBe(0);
    await env.tracker.finish();

    const other = newEnv();
    await other.tracker.prepare(runConfig({}, { countSteps: true }), USER);
    await other.tracker.start({ motionPermission: "granted" });
    await other.clock.advance(3_500);
    expect(other.tracker.getSnapshot().steps.state).toBe("unavailable");
    other.steps.motion(other.clock.now());
    await other.clock.advance(1_000);
    expect(other.tracker.getSnapshot().steps).toEqual({ state: "active", source: "motion" });
    await other.tracker.finish();
  });
});
