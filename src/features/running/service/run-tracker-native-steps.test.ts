import { afterEach, describe, expect, it } from "vitest";
import { IDBFactory } from "fake-indexeddb";

import { summaryProvenance } from "../ui/summary/metric-provenance";
import { createRunRepository } from "../storage/run-repository";
import {
  createFakeAnnouncer,
  createFakeClock,
  createFakeLifecycle,
  createFakeLocation,
  createFakeLocks,
  createFakeSteps,
  createFakeWakeLock,
  createTrackerEnv,
  fixAt,
  runConfig,
  T0,
  USER,
} from "./test-utils/fake-services";
import { fakePedometer } from "./test-utils/fake-pedometer";
import { STEP_DATA_TIMEOUT_MS } from "./step-provider";
import { createRunTracker, STEP_CATCH_UP_MS } from "./run-tracker";
import { createAppStepProvider, createNativeStepProvider } from "./native-step-provider";

import type { RunEventRecord, RunEventType, RunRecord, RunSettings, RunStepRecord } from "../model/types";
import type { TrackerEnv, TrackerEnvOptions } from "./test-utils/fake-services";
import type { FakePedometerOptions } from "./test-utils/fake-pedometer";
import type { RunTrackerInstance } from "./run-tracker";
import type { NativePedometerHandle, PedometerPermissionState } from "./native-step-provider";

/** The phone's pedometer in the store app: steps counted with the screen locked come late, and are all counted. */

const envs: TrackerEnv[] = [];

const newEnv = (options: TrackerEnvOptions = {}) => {
  const env = createTrackerEnv({ locationKind: "native", stepSource: "native", ...options });
  envs.push(env);
  return env;
};

const trackers: RunTrackerInstance[] = [];

afterEach(() => {
  for (const env of envs.splice(0)) env.tracker.dispose();
  for (const tracker of trackers.splice(0)) tracker.dispose();
});

const stepSamples = (records: RunRecord[]) => records.filter((record): record is RunStepRecord => record.kind === "steps");
const eventOf = (records: RunRecord[], type: RunEventType) =>
  records.find((record): record is RunEventRecord => record.kind === "event" && record.type === type);
const finishEvent = (records: RunRecord[]) => eventOf(records, "finish");
const eventTypes = (records: RunRecord[]) => records.filter((record) => record.kind === "event").map((record) => record.type);
/** The step samples written before a record (by seq). */
const samplesBefore = (records: RunRecord[], record: RunRecord | undefined) =>
  stepSamples(records.filter((item) => record !== undefined && item.seq < record.seq));

/**
 * Android's step counter reports its value right after its registration: that first event (0 steps) is the origin of
 * its count. The fake's Android mode tells no origin until its first event (iOS's counts from the start).
 */
function registerPedometer(env: TrackerEnv) {
  if (env.steps.originAt?.() === null) env.steps.deliver(env.clock.now());
}

/** `firstEvent: false`: Android's first event does not come at the start (see registerPedometer). */
async function startRun(env: TrackerEnv, settings: Partial<RunSettings> = {}, { firstEvent = true } = {}) {
  await env.tracker.prepare(runConfig({}, { countSteps: true, ...settings }), USER);
  await env.tracker.start({ motionPermission: "granted" });
  const id = env.tracker.getSnapshot().sessionId;
  if (!id) throw new Error("no session");
  if (firstEvent) registerPedometer(env);
  return id;
}

/** Steps with the page visible: one event per second. */
async function walk(env: TrackerEnv, seconds: number, perSecond = 3) {
  for (let i = 0; i < seconds; i++) {
    await env.clock.advance(1_000);
    env.steps.step(perSecond, env.clock.now());
  }
}

/** Steps with the screen locked: the phone counts them, no event reaches the page. */
async function walkLocked(env: TrackerEnv, seconds: number, perSecond = 3) {
  for (let i = 0; i < seconds; i++) {
    await env.clock.advance(1_000);
    env.steps.countSilently(perSecond);
  }
}

/**
 * Seconds of a run with the store app's GPS (it records in the background too, one fix per second, `speed` m/s north)
 * and `perSecond` steps: delivered to the page, or counted silently (screen locked, no event).
 */
async function run(
  env: TrackerEnv,
  position: { y: number },
  seconds: number,
  speed: number,
  perSecond: number,
  steps: "events" | "silent",
) {
  for (let i = 0; i < seconds; i++) {
    await env.clock.advance(1_000);
    position.y += speed;
    env.location.emit(fixAt(env.clock.now(), position.y, speed));
    if (perSecond === 0) continue;
    if (steps === "events") env.steps.step(perSecond, env.clock.now());
    else env.steps.countSilently(perSecond);
  }
}

describe("run tracker: the phone's pedometer with the screen locked", () => {
  it("counts every step of a locked screen with the first event after the return, and covers that time", async () => {
    const env = newEnv();
    const id = await startRun(env);
    expect(env.tracker.getSnapshot().steps).toEqual({ state: "active", source: "native" });
    await walk(env, 60);
    env.lifecycle.emit("hidden");
    await walkLocked(env, 300);
    env.lifecycle.emit("visible");
    await env.clock.advance(300);
    env.steps.deliver(env.clock.now());
    await walk(env, 60);
    await env.tracker.finish();

    const summary = (await env.repository.getSession(id))?.summary;
    // 60 s + 5 min locked + 60 s at 3 steps/s
    expect(summary?.steps).toMatchObject({ source: "native", status: "measured", count: 1_260, coverage: 1 });
    // Over the whole active time, which is covered (the 3 steps of a sample taken twice at the hide are not in it)
    expect(summary?.steps.cadenceSpm).toBeCloseTo(1_257 / (summary!.activeMs / 60_000), 9);
    expect(summaryProvenance(summary!, "free").steps).toEqual({ kind: "measured", reason: "steps_native" });
    // One baseline (the start): the return is no new origin, its jump is counted
    const samples = stepSamples(await env.repository.getRecords(id));
    expect(samples.filter((sample) => sample.baseline)).toHaveLength(1);
    expect(samples.every((sample) => sample.source === "native")).toBe(true);
  });

  it("never counts the steps taken during a pause, even when they arrive after an unlock", async () => {
    const env = newEnv();
    const id = await startRun(env);
    await walk(env, 30);
    await env.tracker.pause();
    env.lifecycle.emit("hidden");
    await walkLocked(env, 40);
    env.lifecycle.emit("visible");
    await env.clock.advance(300);
    env.steps.deliver(env.clock.now());
    await env.tracker.resume();
    await walk(env, 30);
    await env.tracker.finish();

    const summary = (await env.repository.getSession(id))?.summary;
    // 90 before the pause, 90 after the resume; the 120 of the pause are not counted
    expect(summary?.steps).toMatchObject({ source: "native", status: "measured", count: 180 });
    expect(summary?.steps.coverage).toBeGreaterThan(0.95);
  });

  it("waits at the finish for the first event after an unlock, then dates the last sample and the end at the tap", async () => {
    const env = newEnv();
    const id = await startRun(env);
    await walk(env, 20);
    env.lifecycle.emit("hidden");
    await walkLocked(env, 60);
    env.lifecycle.emit("visible");
    const tap = env.clock.now();
    const finished = env.tracker.finish();
    // Ending: no position may be recorded while the pedometer's last total comes
    expect(env.tracker.getSnapshot().phase).toBe("finishing");
    expect(env.location.isActive()).toBe(false);
    await env.clock.advance(400);
    env.steps.deliver(env.clock.now());
    await finished;

    expect(env.tracker.getSnapshot().phase).toBe("finished");
    const records = await env.repository.getRecords(id);
    const last = stepSamples(records).at(-1);
    expect(last).toMatchObject({ at: tap, total: 240 });
    expect(finishEvent(records)?.at).toBe(tap);
    expect(env.steps.catchUps).toEqual([{ at: tap, staleSince: tap }]);
    expect((await env.repository.getSession(id))?.summary?.steps.count).toBe(240);
  });

  it(`finishes after ${STEP_CATCH_UP_MS} ms without an event: the stale stretch is neither counted nor covered`, async () => {
    const env = newEnv();
    const id = await startRun(env);
    await walk(env, 20);
    env.lifecycle.emit("hidden");
    await walkLocked(env, 10);
    env.lifecycle.emit("visible");
    const tap = env.clock.now();
    const finished = env.tracker.finish();
    await env.clock.advance(STEP_CATCH_UP_MS - 1);
    expect(env.tracker.getSnapshot().phase).toBe("finishing");
    await env.clock.advance(1);
    await finished;
    expect(env.tracker.getSnapshot().phase).toBe("finished");

    const records = await env.repository.getRecords(id);
    // No closing sample with the stale total: the last one is the hide's (20 s), the finish drops the reference
    expect(stepSamples(records).at(-1)).toMatchObject({ at: tap - 10_000, total: 60 });
    expect(finishEvent(records)?.at).toBe(tap);
    const summary = (await env.repository.getSession(id))!.summary!;
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 60 });
    // 20 s covered over 30 s of active time: partial, said so
    expect(summary.steps.coverage).toBeCloseTo(20_000 / 30_000, 9);
    expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "partial", reason: "steps_coverage" });
  });

  it("finishes at once when the pedometer's total is fresh (never hidden, or an event since the return)", async () => {
    const env = newEnv();
    await startRun(env);
    await walk(env, 10);
    env.lifecycle.emit("hidden");
    env.lifecycle.emit("visible");
    await walk(env, 2);
    const finished = env.tracker.finish();
    expect(env.tracker.getSnapshot().phase).toBe("finishing");
    await finished;
    expect(env.tracker.getSnapshot().phase).toBe("finished");
    expect(env.steps.catchUps).toHaveLength(1);
  });

  it("asks iOS for the exact count since the start before the last sample", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    const id = await startRun(env);
    await walk(env, 20);
    // Counted by the phone, not delivered yet (the updates lag behind)
    await walkLocked(env, 3);
    await env.tracker.finish();
    expect((await env.repository.getSession(id))?.summary?.steps.count).toBe(69);
  });

  it("ignores pause, lap and a second finish while the last total comes", async () => {
    const env = newEnv();
    const id = await startRun(env);
    await walk(env, 10);
    env.lifecycle.emit("hidden");
    await walkLocked(env, 10);
    env.lifecycle.emit("visible");
    const first = env.tracker.finish();
    await env.tracker.pause();
    await env.tracker.lap();
    const second = env.tracker.finish();
    await env.clock.advance(200);
    env.steps.deliver(env.clock.now());
    await expect(Promise.all([first, second])).resolves.toEqual([id, id]);
    const types = (await env.repository.getRecords(id)).filter((record) => record.kind === "event").map((record) => record.type);
    expect(types).toEqual(["start", "finish"]);
    expect((await env.repository.getSession(id))?.summary?.steps.count).toBe(60);
  });

  it("Android locked before its first event: nothing is counted before it, and the summary says partial", async () => {
    const env = newEnv();
    // The step counter's first event does not come before the screen is locked
    const id = await startRun(env, {}, { firstEvent: false });
    await env.clock.advance(10);
    env.lifecycle.emit("hidden");
    // 5 min in the pocket: the 900 steps come before the first event, Android never counts them
    await walkLocked(env, 300);
    env.lifecycle.emit("visible");
    await env.clock.advance(300);
    const firstEvent = env.clock.now();
    env.steps.deliver(firstEvent);
    await walk(env, 70);
    await env.tracker.finish();

    const records = await env.repository.getRecords(id);
    // The origin is the first event (0 steps), never the start
    expect(stepSamples(records).filter((sample) => sample.baseline)).toEqual([expect.objectContaining({ at: firstEvent, total: 0 })]);
    const summary = (await env.repository.getSession(id))!.summary!;
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 210 });
    expect(summary.steps.coverage).toBeCloseTo(70_000 / summary.activeMs, 9);
    expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "partial", reason: "steps_coverage" });
  });

  it("keeps the motion estimate's silence rule: a hidden page there is not covered (provider of the older apps)", async () => {
    const env = newEnv({ stepSource: "motion" });
    const id = await startRun(env);
    await walk(env, 30);
    env.lifecycle.emit("hidden");
    await env.clock.advance(60_000);
    env.lifecycle.emit("visible");
    await walk(env, 30);
    await env.tracker.finish();
    const summary = (await env.repository.getSession(id))?.summary;
    expect(summary?.steps).toMatchObject({ source: "motion", status: "estimated" });
    expect(summary?.steps.coverage).toBeLessThan(0.6);
    expect(env.steps.catchUps).toEqual([]);
  });
});

describe("run tracker: a pause while the pedometer's total lags", () => {
  /** 20 s visible, then 60 s with the screen locked (180 steps the page has not received), back 100 ms before the tap. */
  async function lockedThenBack(env: TrackerEnv) {
    const id = await startRun(env);
    await walk(env, 20);
    env.lifecycle.emit("hidden");
    await walkLocked(env, 60);
    env.lifecycle.emit("visible");
    await env.clock.advance(100);
    return id;
  }

  it("Android: waits for the first event after the unlock, controls ignored, sample and pause dated at the tap", async () => {
    const env = newEnv();
    const id = await lockedThenBack(env);
    const tap = env.clock.now();
    const paused = env.tracker.pause();
    // On hold: a second pause and a lap are ignored, a position received meanwhile comes after the pause
    expect(env.tracker.getSnapshot().phase).toBe("recording");
    await env.tracker.pause();
    await env.tracker.lap();
    env.location.emit(fixAt(env.clock.now(), 0, 0));
    await env.clock.advance(400);
    expect(env.tracker.getSnapshot().phase).toBe("recording");
    env.steps.deliver(env.clock.now());
    await paused;
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    await env.tracker.resume();
    await walk(env, 10);
    await env.tracker.finish();

    const records = await env.repository.getRecords(id);
    const pause = eventOf(records, "pause");
    expect(pause?.at).toBe(tap);
    expect(samplesBefore(records, pause).at(-1)).toMatchObject({ at: tap, total: 240, source: "native" });
    expect(eventTypes(records)).toEqual(["start", "pause", "resume", "finish"]);
    const fix = records.find((record) => record.kind === "fix");
    expect(fix!.seq).toBeGreaterThan(pause!.seq);
    expect(env.steps.catchUps[0]).toEqual({ at: tap, staleSince: tap - 100 });
    const summary = (await env.repository.getSession(id))!.summary!;
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 270, coverage: 1 });
  });

  it(`Android: without an event the pause comes after ${STEP_CATCH_UP_MS} ms, dated at the tap, the locked stretch uncovered`, async () => {
    const env = newEnv();
    const id = await lockedThenBack(env);
    const tap = env.clock.now();
    const paused = env.tracker.pause();
    await env.clock.advance(STEP_CATCH_UP_MS - 1);
    expect(env.tracker.getSnapshot().phase).toBe("recording");
    await env.clock.advance(1);
    await paused;
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    // The steps of the locked screen arrive during the pause: never counted
    env.steps.deliver(env.clock.now());
    await env.tracker.resume();
    await walk(env, 10);
    await env.tracker.finish();

    const records = await env.repository.getRecords(id);
    const pause = eventOf(records, "pause");
    expect(pause?.at).toBe(tap);
    // No closing sample with the stale total: the last one before the pause is the hide's
    expect(samplesBefore(records, pause).at(-1)).toMatchObject({ at: T0 + 20_000, total: 60 });
    const summary = (await env.repository.getSession(id))!.summary!;
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 90 });
    // 20 s before the lock and 10 s after the resume, over 80.1 + 10 s of active time
    expect(summary.activeMs).toBe(90_100);
    expect(summary.steps.coverage).toBeCloseTo(30_000 / 90_100, 9);
    expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "partial", reason: "steps_coverage" });
  });

  it("iOS: asks the exact count up to the tap before the pause", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    const id = await lockedThenBack(env);
    const tap = env.clock.now();
    await env.tracker.pause();
    await env.clock.advance(5_000);
    await env.tracker.finish();

    const records = await env.repository.getRecords(id);
    const pause = eventOf(records, "pause");
    expect(pause?.at).toBe(tap);
    expect(samplesBefore(records, pause).at(-1)).toMatchObject({ at: tap, total: 240 });
    expect(env.steps.catchUps).toEqual([{ at: tap, staleSince: tap - 100 }]);
    const summary = (await env.repository.getSession(id))!.summary!;
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 240, coverage: 1 });
  });

  it("Android: pauses at once when the total is fresh (an event since the return)", async () => {
    const env = newEnv();
    await lockedThenBack(env);
    env.steps.deliver(env.clock.now() + 50);
    await env.clock.advance(100);
    const tap = env.clock.now();
    const paused = env.tracker.pause();
    // Asked, nothing to wait for: the pause is written in the tap
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    await paused;
    expect(env.steps.catchUps).toEqual([{ at: tap, staleSince: null }]);
  });
});

describe("run tracker: an automatic pause while the pedometer's total lags", () => {
  /**
   * 30 s running visible, 30 s running with the screen locked (steps delivered in the background, or counted silently),
   * then `undelivered` seconds more whose steps the system no longer delivers (events stopping partway through the
   * lock), then standing still locked: the automatic pause is decided with the page hidden. Back on the page, the
   * pedometer's total of the return, then the finish during the pause: its last sample, written while paused, closes a
   * stretch the engine carried across the pause. Returns the stop time (`since`).
   */
  async function lockedStop(env: TrackerEnv, background: "events" | "silent", undelivered = 0) {
    const id = await startRun(env, { autoPause: true });
    const position = { y: 0 };
    await run(env, position, 30, 3, 3, "events");
    env.lifecycle.emit("hidden");
    await run(env, position, 30, 3, 3, background);
    await run(env, position, undelivered, 3, 3, "silent");
    const stopAt = env.clock.now() + 1_000;
    await run(env, position, 15, 0, 0, background);
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    env.lifecycle.emit("visible");
    await env.clock.advance(300);
    // The steps counted meanwhile reach the page
    env.steps.deliver(env.clock.now());
    const finished = env.tracker.finish();
    await env.clock.advance(STEP_CATCH_UP_MS);
    await finished;
    const records = await env.repository.getRecords(id);
    const autoPause = eventOf(records, "auto_pause");
    expect(autoPause?.data?.since).toBe(stopAt);
    const closing = samplesBefore(records, finishEvent(records)).at(-1);
    return {
      records,
      stopAt,
      before: samplesBefore(records, autoPause),
      // The finish's sample, written during the automatic pause
      closing: closing && closing.seq > autoPause!.seq ? closing : undefined,
      summary: (await env.repository.getSession(id))!.summary!,
    };
  }

  it("iOS: closes the steps at the stop with the exact count of that moment, written as an ordinary sample", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    const { stopAt, before, summary } = await lockedStop(env, "silent");
    expect(env.steps.catchUpTos).toEqual([stopAt]);
    expect(before.at(-1)).toMatchObject({ at: stopAt, total: 180, source: "native" });
    expect(before.at(-1)?.baseline).toBeUndefined();
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 180, coverage: 1 });
  });

  it("iOS: a count that does not come within the catch-up leaves the stretch open, closed by the finish's total", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    env.steps.stalled = true;
    const { stopAt, before, closing, summary } = await lockedStop(env, "silent");
    expect(env.steps.catchUpTos).toEqual([stopAt]);
    expect(before.at(-1)).toMatchObject({ at: T0 + 30_000, total: 90 });
    // Its exact count did not come at the finish either: the last update received, after the return
    expect(closing).toMatchObject({ total: 180 });
    expect(closing!.at).toBeGreaterThan(stopAt);
    // Carried across the pause: the 90 locked steps counted, covered up to the stop
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 180, coverage: 1 });
  });

  it("Android without fresh data (no history to ask): the stretch is carried across the pause to the finish's total", async () => {
    const env = newEnv();
    const { stopAt, before, closing, summary } = await lockedStop(env, "silent");
    expect(env.steps.catchUpTos).toEqual([stopAt]);
    // Nothing closes the stretch at the stop
    expect(before.at(-1)).toMatchObject({ at: T0 + 30_000, total: 90 });
    // The finish's total (fresh: an event since the return), dated at the tap, closes it
    expect(closing).toMatchObject({ at: env.clock.now() - STEP_CATCH_UP_MS, total: 180 });
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 180, coverage: 1 });
    expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "measured", reason: "steps_native" });
  });

  it("Android, events stopping partway through the lock: the steps the system kept come with the finish's total", async () => {
    const env = newEnv();
    const { stopAt, before, closing, summary } = await lockedStop(env, "events", 30);
    expect(env.steps.catchUpTos).toEqual([stopAt]);
    // The total stayed "fresh" (an event after the hide), but no sample runs past the last event (60 s)
    expect(before.at(-1)).toMatchObject({ at: T0 + 60_000, total: 180 });
    // The 90 steps the system kept arrive at the return: carried across the pause, counted, covered up to the stop
    expect(closing).toMatchObject({ total: 270 });
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 270, coverage: 1 });
  });

  it("iOS, events stopping partway through the lock: the exact count at the stop, whatever the freshness", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    const { stopAt, before, summary } = await lockedStop(env, "events", 30);
    expect(env.steps.catchUpTos).toEqual([stopAt]);
    expect(before.at(-1)).toMatchObject({ at: stopAt, total: 270 });
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 270, coverage: 1 });
  });

  it("Android with events in the background (the app's patched plugin): every step, covered up to the stop", async () => {
    const env = newEnv();
    const { stopAt, before, summary } = await lockedStop(env, "events");
    // Asked (the page is hidden), no history on Android
    expect(env.steps.catchUpTos).toEqual([stopAt]);
    // The last step came a second before the stop: the hidden page's samples never run past it
    expect(before.at(-1)).toMatchObject({ at: stopAt - 1_000, total: 180 });
    // That last second is closed by the finish's total (no step in it): covered
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 180, coverage: 1 });
    expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "measured", reason: "steps_native" });
  });

  it("Android, back without an event: a finish during the pause waits for the total of its tap, then closes the stretch", async () => {
    const env = newEnv();
    const id = await startRun(env, { autoPause: true });
    const position = { y: 0 };
    await run(env, position, 30, 3, 3, "events");
    env.lifecycle.emit("hidden");
    await run(env, position, 30, 3, 3, "silent");
    await run(env, position, 15, 0, 0, "silent");
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    env.lifecycle.emit("visible");
    await env.clock.advance(300);
    // The total is stale at the tap: the finish asks Android's, which comes 400 ms later
    const tapAt = env.clock.now();
    const finished = env.tracker.finish();
    await env.clock.advance(400);
    env.steps.deliver(env.clock.now());
    await finished;

    expect(env.steps.catchUps.at(-1)).toMatchObject({ at: tapAt });
    const records = await env.repository.getRecords(id);
    const autoPause = eventOf(records, "auto_pause");
    // Its sample, written during the pause and dated at the tap, closes the stretch carried across it
    expect(stepSamples(records.filter((record) => record.seq > autoPause!.seq))).toEqual([
      expect.objectContaining({ at: tapAt, total: 180 }),
    ]);
    const summary = (await env.repository.getSession(id))!.summary!;
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 180, coverage: 1 });
  });

  it("writes no step sample at a finish during a manual pause, nor for the motion estimate, as before", async () => {
    const manual = newEnv();
    const manualId = await startRun(manual);
    await walk(manual, 30);
    await manual.tracker.pause();
    await walk(manual, 10);
    await manual.tracker.finish();
    const manualRecords = await manual.repository.getRecords(manualId);
    const pause = eventOf(manualRecords, "pause");
    expect(stepSamples(manualRecords.filter((record) => record.seq > pause!.seq))).toEqual([]);

    const motion = newEnv({ stepSource: "motion" });
    const motionId = await startRun(motion, { autoPause: true });
    const position = { y: 0 };
    await run(motion, position, 30, 3, 3, "events");
    // Motion data flows during the stop, without a step: the estimate is never silent, only its source keeps it out
    for (let i = 0; i < 15; i++) {
      await motion.clock.advance(1_000);
      motion.location.emit(fixAt(motion.clock.now(), position.y, 0));
      motion.steps.motion(motion.clock.now());
    }
    expect(motion.tracker.getSnapshot().phase).toBe("paused");
    motion.steps.step(5, motion.clock.now());
    await motion.tracker.finish();
    const motionRecords = await motion.repository.getRecords(motionId);
    const autoPause = eventOf(motionRecords, "auto_pause");
    expect(stepSamples(motionRecords.filter((record) => record.seq > autoPause!.seq))).toEqual([]);
  });

  it("Android, events held while running locked then delivered after the stop: never dated at the stop", async () => {
    const env = newEnv();
    const id = await startRun(env, { autoPause: true });
    const position = { y: 0 };
    await run(env, position, 30, 3, 3, "events");
    env.lifecycle.emit("hidden");
    await run(env, position, 30, 3, 3, "events");
    // The system holds the events of the last 30 s of running, then of the stop
    await run(env, position, 30, 3, 3, "silent");
    const stopAt = env.clock.now() + 1_000;
    await run(env, position, 5, 0, 0, "silent");
    // The held batch reaches the page after the stop, before the automatic pause is decided, no sample in between
    await env.clock.advance(500);
    env.steps.deliver(env.clock.now());
    expect(env.tracker.getSnapshot().phase).toBe("recording");
    await run(env, position, 10, 0, 0, "silent");
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    env.lifecycle.emit("visible");
    // No event since the return: the finish waits for Android's, which does not come (standing still)
    const finished = env.tracker.finish();
    await env.clock.advance(STEP_CATCH_UP_MS);
    await finished;

    const records = await env.repository.getRecords(id);
    const autoPause = eventOf(records, "auto_pause");
    expect(autoPause?.data?.since).toBe(stopAt);
    // The total known before the stop is that of the last event before the hold (60 s): dated there, never at the stop
    expect(samplesBefore(records, autoPause).at(-1)).toMatchObject({ at: T0 + 60_000, total: 180 });
    // The stale total writes no sample at the finish: the stretch carried across the pause is dropped there
    expect(stepSamples(records.filter((record) => record.seq > autoPause!.seq))).toEqual([]);
    const summary = (await env.repository.getSession(id))!.summary!;
    // 270 steps, 90 of them never counted: the coverage says it
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 180 });
    expect(summary.steps.coverage).toBeCloseTo(60_000 / (stopAt - T0), 9);
    expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "partial", reason: "steps_coverage" });
  });
});

describe("run tracker: an automatic restart while the pedometer's total lags", () => {
  /**
   * 30 s visible, 30 s locked whose steps still reach the page, 30 s locked the system no longer delivers, a stop (the
   * automatic pause) with 20 steps on the spot, then 30 s of running again, still locked: the restart is decided with
   * the page hidden. `release`: the held events reach the page with the first step of the departure (Android), or
   * never (iOS: its updates stopped in the background). Back on a visible page, 30 s more, then the finish.
   */
  async function lockedRestart(env: TrackerEnv, release: boolean) {
    const id = await startRun(env, { autoPause: true });
    const position = { y: 0 };
    await run(env, position, 30, 3, 3, "events");
    env.lifecycle.emit("hidden");
    await run(env, position, 30, 3, 3, "events");
    await run(env, position, 30, 3, 3, "silent");
    await run(env, position, 15, 0, 0, "silent");
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    // On the spot during the automatic pause: never counted
    await run(env, position, 10, 0, 2, "silent");
    await run(env, position, 1, 3, 3, release ? "events" : "silent");
    await run(env, position, 29, 3, 3, release ? "events" : "silent");
    expect(env.tracker.getSnapshot().phase).toBe("recording");
    env.lifecycle.emit("visible");
    await env.clock.advance(300);
    // The first update after the return (iOS's carries everything since the start of its measurement)
    env.steps.deliver(env.clock.now());
    await run(env, position, 30, 3, 3, "events");
    await env.tracker.finish();
    const records = await env.repository.getRecords(id);
    return { records, summary: (await env.repository.getSession(id))!.summary! };
  }

  /** Steps taken while recording: 90 before the lock, 180 locked before the stop, 90 of the departure, 90 at the end. */
  const TAKEN = 450;

  it("iOS (events, then silent): the exact count of the stop, then the first total after the restart as the reference", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    const { records, summary } = await lockedRestart(env, false);
    const autoPause = eventOf(records, "auto_pause");
    const autoResume = eventOf(records, "auto_resume");
    // The stop closed with the exact count of that moment
    expect(samplesBefore(records, autoPause).at(-1)).toMatchObject({ at: autoPause?.data?.since, total: 270 });
    // No baseline dated at the departure with a total of before the pause: the first sample after the restart is the
    // reference, with every step of the pause in it
    const after = stepSamples(records.filter((record) => record.seq > autoResume!.seq));
    expect(after.some((sample) => sample.at === autoResume?.data?.since)).toBe(false);
    expect(after[0].total).toBeGreaterThanOrEqual(TAKEN - 90 + 20);
    // 270 up to the stop, then only steps of the visible end: the 20 of the pause never, nothing twice
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 270 + (TAKEN + 20 - after[0].total) });
    expect(summary.steps.count).toBeLessThanOrEqual(TAKEN - 90);
    expect(summary.steps.cadenceSpm).toBeLessThanOrEqual(300);
    // The departure, locked, is not covered: said partial
    expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "partial", reason: "steps_coverage" });
  });

  it("Android, held events delivered at the departure: the stretch carried across the pause, no burst of cadence", async () => {
    const env = newEnv();
    const { records, summary } = await lockedRestart(env, true);
    const autoPause = eventOf(records, "auto_pause");
    const autoResume = eventOf(records, "auto_resume");
    // The stop was not closed: the last sample before it is that of the last event before the hold (60 s)
    expect(samplesBefore(records, autoPause).at(-1)).toMatchObject({ at: T0 + 60_000, total: 180 });
    const after = stepSamples(records.filter((record) => record.seq > autoResume!.seq));
    expect(after.some((sample) => sample.at === autoResume?.data?.since)).toBe(false);
    // The first sample after the restart, dated after it, closes the carried stretch: the held steps and those of the
    // pause are in it
    expect(after[0].total).toBeGreaterThanOrEqual(270 + 20);
    expect(after[0].at).toBeGreaterThan(autoResume!.data!.since!);
    // Every step counted, the 20 taken on the spot during the pause too (the known limit of an automatic pause)
    expect(summary.steps.count).toBe(TAKEN + 20);
    // The pause excluded from the covered time (160 steps/min if it were covered): a running cadence, no burst
    expect(summary.steps.cadenceSpm).toBeGreaterThan(180);
    expect(summary.steps.cadenceSpm).toBeLessThanOrEqual(200);
    expect(summary.steps.coverage).toBe(1);
    expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "measured", reason: "steps_native" });
  });

  it("iOS, back without an update before the stop: the exact count of the stop is the total of the departure", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    const id = await startRun(env, { autoPause: true });
    const position = { y: 0 };
    await run(env, position, 30, 3, 3, "events");
    env.lifecycle.emit("hidden");
    await run(env, position, 30, 3, 3, "silent");
    // Back, then the stop at once: no update since the return, the stop is closed with the exact count
    env.lifecycle.emit("visible");
    await run(env, position, 20, 0, 0, "events");
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    await run(env, position, 30, 3, 3, "events");
    await env.tracker.finish();

    const records = await env.repository.getRecords(id);
    const autoPause = eventOf(records, "auto_pause");
    const autoResume = eventOf(records, "auto_resume");
    expect(samplesBefore(records, autoPause).at(-1)).toMatchObject({ at: autoPause?.data?.since, total: 180 });
    // The page stayed visible since that count: the departure is counted from it, like its distance (an ordinary
    // sample: nothing carried across the pause, it is the reference)
    const after = stepSamples(records.filter((record) => record.seq > autoResume!.seq));
    expect(after[0]).toMatchObject({ at: autoResume?.data?.since, total: 180 });
    expect(after[0].baseline).toBeUndefined();
    const summary = (await env.repository.getSession(id))!.summary!;
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 270 });
  });

  it("Android, unlocked during a stop decided locked: the departure's sample closes the stretch carried across it", async () => {
    const env = newEnv();
    const id = await startRun(env, { autoPause: true });
    const position = { y: 0 };
    await run(env, position, 30, 3, 3, "events");
    env.lifecycle.emit("hidden");
    // Counted silently (Android 1.2.0's batches minutes apart): nothing closes the stretch at the stop
    await run(env, position, 120, 3, 3, "silent");
    await run(env, position, 15, 0, 0, "silent");
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    // Unlocked during the stop: the held batch arrives while paused, then a few seconds standing, page visible
    env.lifecycle.emit("visible");
    await env.clock.advance(300);
    env.steps.deliver(env.clock.now());
    await run(env, position, 10, 0, 0, "events");
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    await run(env, position, 30, 3, 3, "events");
    expect(env.tracker.getSnapshot().phase).toBe("recording");
    await env.tracker.finish();

    const records = await env.repository.getRecords(id);
    const autoPause = eventOf(records, "auto_pause");
    const autoResume = eventOf(records, "auto_resume");
    expect(samplesBefore(records, autoPause).at(-1)).toMatchObject({ at: T0 + 30_000, total: 90 });
    // The page stayed visible since the batch: the departure's sample, dated `since`, is an ordinary one (a baseline
    // would drop the carried reference, and the 360 locked steps with it)
    const after = stepSamples(records.filter((record) => record.seq > autoResume!.seq));
    expect(after[0]).toMatchObject({ at: autoResume?.data?.since, total: 450 });
    expect(after[0].baseline).toBeUndefined();
    const summary = (await env.repository.getSession(id))!.summary!;
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 540, coverage: 1 });
    expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "measured", reason: "steps_native" });
  });
});

describe("run tracker: a locked walk whose pedometer delivers batches minutes apart", () => {
  /**
   * The walk of Android app 1.2.0 that motivated run-engine-5: screen locked from the start, automatic pause on, the
   * GPS service recording all along, but the system delivering the pedometer's events in batches minutes apart. A
   * stop of about 30 s falls between two batches: the batch after the restart brings the steps of the whole stretch.
   */
  it("counts the steps of a batch that spans an automatic pause, the pause not covered", async () => {
    const env = newEnv();
    const id = await startRun(env, { autoPause: true });
    const position = { y: 0 };
    env.lifecycle.emit("hidden");
    await run(env, position, 120, 1.5, 2, "silent");
    const firstBatchAt = env.clock.now();
    env.steps.deliver(firstBatchAt);
    await run(env, position, 150, 1.5, 2, "silent");
    // The stop, then the walk on: no batch meanwhile
    await run(env, position, 30, 0, 0, "silent");
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    await run(env, position, 60, 1.5, 2, "silent");
    expect(env.tracker.getSnapshot().phase).toBe("recording");
    const batchAt = env.clock.now();
    env.steps.deliver(batchAt);
    await run(env, position, 120, 1.5, 2, "silent");
    env.steps.deliver(env.clock.now());
    env.lifecycle.emit("visible");
    await env.clock.advance(300);
    env.steps.deliver(env.clock.now());
    await env.tracker.finish();

    const records = await env.repository.getRecords(id);
    const autoPause = eventOf(records, "auto_pause");
    const autoResume = eventOf(records, "auto_resume");
    // Nothing closed the stretch at the stop nor at the restart: the first batch is the reference across the pause
    expect(samplesBefore(records, autoPause).at(-1)).toMatchObject({ at: firstBatchAt, total: 240 });
    const after = stepSamples(records.filter((record) => record.seq > autoResume!.seq));
    expect(after[0]).toMatchObject({ at: batchAt, total: 240 + 300 + 120 });
    const summary = (await env.repository.getSession(id))!.summary!;
    // 900 steps walked, all counted (run-engine-4 kept 480: the batch after the restart only became a reference)
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 900 });
    expect(summary.steps.coverage).toBeGreaterThanOrEqual(0.98);
    // 2 steps/s over the covered time, the 29 s of the pause excluded from it (112.4 steps/min if they were covered)
    expect(summary.steps.cadenceSpm).toBeGreaterThan(118);
    expect(summary.steps.cadenceSpm).toBeLessThanOrEqual(130);
    expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "measured", reason: "steps_native" });
  });
});

describe("run tracker: the pedometer's events stop partway through a lock", () => {
  /**
   * 30 s visible, then the screen locked: 30 s whose steps still reach the page (the patched Android plugin, iOS's
   * first seconds in the background), then 60 s the phone counts without delivering them. Back 100 ms before the
   * tap: 360 steps, 180 received.
   */
  async function eventsStopWhileLocked(env: TrackerEnv) {
    const id = await startRun(env);
    await walk(env, 30);
    env.lifecycle.emit("hidden");
    await walk(env, 30);
    await walkLocked(env, 60);
    env.lifecycle.emit("visible");
    await env.clock.advance(100);
    return id;
  }

  /** Finish standing (no step, so no Android event after the return). */
  async function finishStanding(env: TrackerEnv, id: string) {
    const tap = env.clock.now();
    const finished = env.tracker.finish();
    await env.clock.advance(STEP_CATCH_UP_MS);
    await finished;
    const records = await env.repository.getRecords(id);
    expect(finishEvent(records)?.at).toBe(tap);
    return { tap, records, summary: (await env.repository.getSession(id))!.summary! };
  }

  /** Pause standing, the kept steps arriving during the pause, then 10 s after the resume. */
  async function pauseStanding(env: TrackerEnv, id: string) {
    const tap = env.clock.now();
    const paused = env.tracker.pause();
    await env.clock.advance(STEP_CATCH_UP_MS);
    await paused;
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    env.steps.deliver(env.clock.now());
    await env.tracker.resume();
    await walk(env, 10);
    await env.tracker.finish();
    const records = await env.repository.getRecords(id);
    const pause = eventOf(records, "pause");
    expect(pause?.at).toBe(tap);
    return { tap, before: samplesBefore(records, pause), summary: (await env.repository.getSession(id))!.summary! };
  }

  it("Android, finish standing: the hidden page's samples end at the last event, the missing steps are said partial", async () => {
    const env = newEnv();
    const id = await eventsStopWhileLocked(env);
    const { records, summary } = await finishStanding(env, id);
    // Neither the ticks of the hidden page nor the return close an interval after the last event (60 s)
    const samples = stepSamples(records);
    expect(samples.at(-1)).toMatchObject({ at: T0 + 60_000, total: 180 });
    expect(samples.every((sample) => sample.at <= T0 + 60_000)).toBe(true);
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 180 });
    expect(summary.steps.coverage).toBeCloseTo(60_000 / 120_100, 9);
    expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "partial", reason: "steps_coverage" });
  });

  it("Android, pause standing: no closing sample past the last event, the steps of the pause never counted", async () => {
    const env = newEnv();
    const id = await eventsStopWhileLocked(env);
    const { before, summary } = await pauseStanding(env, id);
    expect(before.at(-1)).toMatchObject({ at: T0 + 60_000, total: 180 });
    // 180 before the lock's silence, 30 after the resume; 60 s and 10 s covered over 120.1 + 10 s
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 210 });
    expect(summary.steps.coverage).toBeCloseTo(70_000 / 130_100, 9);
    expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "partial", reason: "steps_coverage" });
  });

  it("iOS, finish: the exact count up to the tap brings every step, covered", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    const id = await eventsStopWhileLocked(env);
    const { tap, records, summary } = await finishStanding(env, id);
    expect(stepSamples(records).at(-1)).toMatchObject({ at: tap, total: 360 });
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 360, coverage: 1 });
  });

  it("iOS, pause: the exact count up to the tap brings every step, covered", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    const id = await eventsStopWhileLocked(env);
    const { tap, before, summary } = await pauseStanding(env, id);
    expect(before.at(-1)).toMatchObject({ at: tap, total: 360 });
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 390, coverage: 1 });
  });

  it("iOS without an answer in time: like Android, covered up to the last event only", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    env.steps.stalled = true;
    const id = await eventsStopWhileLocked(env);
    const { records, summary } = await finishStanding(env, id);
    expect(stepSamples(records).at(-1)).toMatchObject({ at: T0 + 60_000, total: 180 });
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 180 });
    expect(summary.steps.coverage).toBeCloseTo(60_000 / 120_100, 9);
  });
});

describe("run tracker: iOS's pedometer and its lagging updates", () => {
  it("dates the origin at the start of the measurement when the screen was locked before the first update", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    const id = await startRun(env);
    env.lifecycle.emit("hidden");
    // 5 min locked before any update: 900 steps counted by the phone
    await walkLocked(env, 300);
    env.lifecycle.emit("visible");
    await env.clock.advance(300);
    // The first update carries every step since the start of the measurement
    env.steps.deliver(env.clock.now());
    await walk(env, 70);
    await env.tracker.finish();

    const records = await env.repository.getRecords(id);
    const baselines = stepSamples(records).filter((sample) => sample.baseline);
    expect(baselines).toEqual([expect.objectContaining({ at: T0, total: 0 })]);
    const summary = (await env.repository.getSession(id))!.summary!;
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 1_110, coverage: 1 });
    // 180 steps/min, never the 1 000 of a locked stretch squeezed into a few seconds
    expect(summary.steps.cadenceSpm).toBeLessThanOrEqual(300);
    expect(summary.steps.cadenceSpm).toBeCloseTo(1_110 / (summary.activeMs / 60_000), 9);
  });

  it("a pause on a visible page asks the exact count up to the tap: the steps its updates have not brought yet", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    const id = await startRun(env);
    await walk(env, 20);
    // Counted by the phone, not delivered yet (the updates lag 2 to 3 s)
    await walkLocked(env, 3);
    const tap = env.clock.now();
    await env.tracker.pause();
    // The late update arrives during the pause: those steps were counted by the exact count, never twice
    env.steps.deliver(env.clock.now());
    await env.tracker.resume();
    await walk(env, 10);
    await env.tracker.finish();

    const records = await env.repository.getRecords(id);
    const pause = eventOf(records, "pause");
    expect(pause?.at).toBe(tap);
    expect(samplesBefore(records, pause).at(-1)).toMatchObject({ at: tap, total: 69 });
    expect(env.steps.catchUps[0]).toEqual({ at: tap, staleSince: null });
    expect((await env.repository.getSession(id))?.summary?.steps).toMatchObject({ source: "native", count: 99, coverage: 1 });
  });

  it.each(["pause", "finish"] as const)(
    "a %s whose exact count does not come: the closing sample is dated at the last update, never at the tap",
    async (action) => {
      const env = newEnv({ stepCatchUp: "ios" });
      env.steps.stalled = true;
      const id = await startRun(env);
      // Updates every second, half a second after the samples
      await env.clock.advance(500);
      await walk(env, 20);
      const lastUpdate = env.clock.now();
      // Counted by the phone, the updates lag behind (and the system never answers the exact count)
      await walkLocked(env, 3);
      const tap = env.clock.now();
      const done = action === "pause" ? env.tracker.pause() : env.tracker.finish();
      await env.clock.advance(STEP_CATCH_UP_MS);
      await done;
      if (action === "pause") await env.tracker.finish();

      const records = await env.repository.getRecords(id);
      const closing = eventOf(records, action);
      expect(closing?.at).toBe(tap);
      expect(samplesBefore(records, closing).at(-1)).toMatchObject({ at: lastUpdate, total: 60 });
      const summary = (await env.repository.getSession(id))!.summary!;
      // 69 steps, 60 received: covered up to the last update only, said partial
      expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 60 });
      expect(summary.steps.coverage).toBeCloseTo((lastUpdate - T0) / (tap - T0), 9);
      expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "partial", reason: "steps_coverage" });
    },
  );

  it("a closing sample of the last update's moment still counts the steps it brought after a sample of that moment", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    env.steps.stalled = true;
    const id = await startRun(env);
    // The sample of 20 s is taken right before the update of that same millisecond (57, then 60)
    await walk(env, 20);
    await walkLocked(env, 3);
    const paused = env.tracker.pause();
    await env.clock.advance(STEP_CATCH_UP_MS);
    await paused;
    await env.tracker.finish();

    const records = await env.repository.getRecords(id);
    const before = samplesBefore(records, eventOf(records, "pause"));
    expect(before.slice(-2)).toEqual([
      expect.objectContaining({ at: T0 + 20_000, total: 57 }),
      expect.objectContaining({ at: T0 + 20_000, total: 60 }),
    ]);
    expect((await env.repository.getSession(id))?.summary?.steps).toMatchObject({ source: "native", count: 60 });
  });

  it("asks no exact count for a pedometer that never reported: no sample, the steps stay unavailable", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    const id = await startRun(env);
    await walkLocked(env, 20);
    await env.tracker.pause();
    expect(env.tracker.getSnapshot().phase).toBe("paused");
    await env.tracker.resume();
    await walkLocked(env, 20);
    await env.tracker.finish();
    expect(env.steps.catchUps).toEqual([]);
    expect(stepSamples(await env.repository.getRecords(id))).toEqual([]);
    expect((await env.repository.getSession(id))?.summary?.steps).toMatchObject({ source: "none", status: "unavailable" });
  });

  it("a resume before the first update drops the origin: the steps of the pause are never counted", async () => {
    const env = newEnv({ stepCatchUp: "ios" });
    const id = await startRun(env);
    // No update yet: walking 10 s, then a pause of 30 s while walking on
    await walkLocked(env, 10);
    await env.tracker.pause();
    await walkLocked(env, 30);
    await env.tracker.resume();
    await env.clock.advance(1_000);
    // The first update counts from the start of the measurement: 30 before the pause and 90 during it
    env.steps.deliver(env.clock.now());
    await walk(env, 20);
    await env.tracker.finish();

    const records = await env.repository.getRecords(id);
    const samples = stepSamples(records);
    // The first total is a new reference after the resume, never compared with the origin of the measurement
    expect(samples[0]).toMatchObject({ baseline: true, source: "native" });
    expect(samples[0].at).toBeGreaterThan(eventOf(records, "resume")!.at);
    expect(samples[0].total).toBeGreaterThanOrEqual(120);
    const steps = (await env.repository.getSession(id))!.summary!.steps;
    expect(steps).toMatchObject({ source: "native", status: "measured" });
    // Only steps taken after the resume (60 at most), never the 120 the first update brought from before it
    expect(steps.count).toBe(180 - samples[0].total);
    expect(steps.count).toBeGreaterThan(0);
  });
});

describe("run tracker: a reload of the page with the screen locked", () => {
  it("restores without covering the locked stretch the first page never received", async () => {
    const factory = new IDBFactory();
    const clock = createFakeClock();
    const locks = createFakeLocks();
    const first = newEnv({ factory, clock, locks });
    const id = await startRun(first);
    await walk(first, 30);
    first.lifecycle.emit("hidden");
    // Locked 2 min: the page's timers still run, but no event comes (the old builds' plugin, or iOS)
    await walkLocked(first, 120);
    // The web view is reloaded while locked: that page writes nothing more
    first.tracker.dispose();

    const second = newEnv({ factory, clock, locks });
    await second.tracker.restore(id, { motionPermission: "granted" });
    registerPedometer(second);
    await walk(second, 30);
    await second.tracker.finish();

    const records = await second.repository.getRecords(id);
    const restore = eventOf(records, "restore");
    // No sample of the locked stretch: the first page's last one is the hide's
    expect(samplesBefore(records, restore).at(-1)).toMatchObject({ at: T0 + 30_000, total: 90 });
    expect(restore?.data?.lastSeenAt).toBe(T0 + 30_000);
    const summary = (await second.repository.getSession(id))!.summary!;
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 180 });
    expect(summary.activeMs).toBe(180_000);
    expect(summary.steps.coverage).toBeCloseTo(60_000 / 180_000, 9);
    expect(summaryProvenance(summary, "free").steps).toEqual({ kind: "partial", reason: "steps_coverage" });
  });
});

describe("run tracker: the store app's step source", () => {
  /** The app's tracker with the real provider over the plugin (and a motion fallback). */
  function appTracker(
    options: FakePedometerOptions = {},
    device: { platform?: NativePedometerHandle["platform"]; userAgent?: string | null } = {},
  ) {
    const clock = createFakeClock();
    const pedometer = fakePedometer(options, clock.now);
    const motion = createFakeSteps();
    const handle = { platform: device.platform ?? "android", plugin: pedometer.plugin };
    const steps = createAppStepProvider(createNativeStepProvider(handle, { now: clock.now, userAgent: device.userAgent ?? null }), motion);
    const repository = createRunRepository(new IDBFactory());
    const lifecycle = createFakeLifecycle();
    const tracker = createRunTracker({
      repository,
      location: createFakeLocation("native"),
      steps,
      wakeLock: createFakeWakeLock(),
      announcer: createFakeAnnouncer(),
      locks: createFakeLocks(),
      clock,
      lifecycle,
      newId: () => crypto.randomUUID(),
    });
    trackers.push(tracker);
    /** As the setup screen and ui/motion-permission.ts do: the permission asked in the tap of "Démarrer" when needed. */
    const start = async () => {
      await tracker.prepare(runConfig({}, { countSteps: true }), USER);
      const motionPermission = steps.support().needsPermission ? await steps.requestPermission() : undefined;
      await tracker.start({ motionPermission });
      return tracker.getSnapshot().sessionId as string;
    };
    return { clock, pedometer, motion, steps, repository, tracker, lifecycle, start };
  }

  /** A run of the Android app with the real provider over the plugin: allowed, the pedometer counts; refused, motion. */
  async function appRun(permission: PedometerPermissionState) {
    const { clock, pedometer, motion, repository, tracker, start } = appTracker({ permission });
    const id = await start();
    await clock.advance(10);
    pedometer.control.emit(0);
    for (let second = 1; second <= 30; second++) {
      await clock.advance(1_000);
      pedometer.control.emit(second * 3);
      motion.step(2, clock.now());
    }
    await tracker.finish();
    return { summary: (await repository.getSession(id))?.summary, pedometer };
  }

  it("counts with the pedometer the runner allowed", async () => {
    const { summary, pedometer } = await appRun("prompt");
    expect(pedometer.control.calls.filter((call) => call === "requestPermissions")).toHaveLength(1);
    expect(summary?.steps).toMatchObject({ source: "native", status: "measured", count: 90 });
  });

  it("falls back to the motion estimate when the pedometer is refused", async () => {
    const { summary, pedometer } = await appRun("denied");
    expect(pedometer.control.calls).not.toContain("startMeasurementUpdates");
    expect(summary?.steps).toMatchObject({ source: "motion", status: "estimated", count: 60 });
  });

  it(`shows the steps as unavailable when the pedometer never reports (after ${STEP_DATA_TIMEOUT_MS} ms), without any sample`, async () => {
    const { clock, pedometer, repository, tracker, start } = appTracker({ permission: "granted" });
    const id = await start();
    expect(tracker.getSnapshot().steps).toEqual({ state: "active", source: "native" });
    await clock.advance(STEP_DATA_TIMEOUT_MS);
    // Started, but not a single measurement: never "counting"
    expect(pedometer.control.calls).toContain("startMeasurementUpdates");
    expect(tracker.getSnapshot().steps).toEqual({ state: "unavailable", source: "none" });
    await clock.advance(60_000);
    await tracker.finish();
    expect(stepSamples(await repository.getRecords(id))).toEqual([]);
    expect((await repository.getSession(id))?.summary?.steps).toMatchObject({ source: "none", status: "unavailable", coverage: 0 });
  });

  it("iPhone locked before the pedometer's first update: counted from the start of the measurement, a real cadence", async () => {
    const { clock, pedometer, repository, tracker, lifecycle, start } = appTracker({ permission: "granted" }, { platform: "ios" });
    const id = await start();
    await clock.advance(10);
    lifecycle.emit("hidden");
    // 5 min in the pocket, no update reaches the page; then the first one, with the 900 steps since the start
    await clock.advance(300_000);
    lifecycle.emit("visible");
    await clock.advance(300);
    pedometer.control.emit(900);
    for (let second = 1; second <= 70; second++) {
      await clock.advance(1_000);
      pedometer.control.emit(900 + second * 3);
    }
    pedometer.control.measured = 1_110;
    await tracker.finish();

    const baselines = stepSamples(await repository.getRecords(id)).filter((sample) => sample.baseline);
    expect(baselines).toEqual([expect.objectContaining({ at: T0, total: 0 })]);
    const summary = (await repository.getSession(id))!.summary!;
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 1_110 });
    expect(summary.steps.coverage).toBeGreaterThan(0.99);
    expect(summary.steps.cadenceSpm).toBeLessThanOrEqual(300);
    expect(summary.steps.cadenceSpm).toBeCloseTo(180, 0);
  });

  it("iPhone: a resume takes the exact count up to the tap as its reference, never a lagging total with steps of the pause", async () => {
    const { clock, pedometer, repository, tracker, start } = appTracker({ permission: "granted" }, { platform: "ios" });
    const id = await start();
    // The phone counts 3 steps a second; its updates (every second) only count up to 2.5 s before, its exact count
    // (getMeasurement) everything up to the tap
    let counted = 0;
    const timeline: Array<{ at: number; counted: number }> = [{ at: -Infinity, counted: 0 }];
    const countedAt = (at: number) => timeline.filter((point) => point.at <= at).at(-1)!.counted;
    const seconds = async (count: number) => {
      for (let second = 0; second < count; second++) {
        await clock.advance(1_000);
        counted += 3;
        timeline.push({ at: clock.now(), counted });
        pedometer.control.emit(countedAt(clock.now() - 2_500));
        pedometer.control.measured = counted;
      }
    };
    await seconds(20);
    await tracker.pause();
    // Walking on during the pause: 30 steps, never counted
    await seconds(10);
    const tap = clock.now();
    // The last update only counts up to 2.5 s before the tap: 6 steps of the pause are missing from its total
    await tracker.resume();
    expect(pedometer.control.queries.at(-1)).toMatchObject({ end: tap });
    await seconds(10);
    await tracker.finish();

    const records = await repository.getRecords(id);
    const resume = records.find((record): record is RunEventRecord => record.kind === "event" && record.type === "resume");
    expect(resume?.at).toBe(tap);
    // The reference of the resumed stretch: dated at the tap, every step up to it (the pause's included)
    const reference = stepSamples(records.filter((record) => record.seq > resume!.seq))[0];
    expect(reference).toMatchObject({ at: tap, total: 90 });
    const summary = (await repository.getSession(id))!.summary!;
    // 60 before the pause and 30 after the resume: none of the 30 of the pause
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 90 });
    expect(summary.steps.coverage).toBeGreaterThan(0.99);
  });

  it("iPhone pedometer that never reports: no exact count at the pause or the finish, the steps stay unavailable", async () => {
    const { clock, pedometer, repository, tracker, start } = appTracker({ permission: "granted" }, { platform: "ios" });
    const id = await start();
    // The system would answer a count, but no update ever came (motion data of the phone off)
    pedometer.control.measured = 42;
    await clock.advance(30_000);
    expect(tracker.getSnapshot().steps).toEqual({ state: "unavailable", source: "none" });
    await tracker.pause();
    await tracker.resume();
    await clock.advance(30_000);
    await tracker.finish();
    expect(pedometer.control.calls).not.toContain("getMeasurement");
    expect(stepSamples(await repository.getRecords(id))).toEqual([]);
    expect((await repository.getSession(id))?.summary?.steps).toMatchObject({ source: "none", status: "unavailable", coverage: 0 });
  });

  it("Android 7 to 9: trusts the granted answer (checkPermissions stays \"prompt\"), the next read and start stay native", async () => {
    const app = appTracker({ noRuntimePermission: true });
    // First read of the setup screen: the user agent names no version here, so "prompt" until the start asks
    await expect(app.steps.pedometer?.()).resolves.toEqual({ permission: "prompt" });
    const first = await app.start();
    await app.clock.advance(10);
    app.pedometer.control.emit(0);
    await app.clock.advance(5_000);
    app.pedometer.control.emit(9);
    await app.clock.advance(5_000);
    await app.tracker.finish();
    expect((await app.repository.getSession(first))?.summary?.steps).toMatchObject({ source: "native", count: 9 });
    // Second read, second start: still the pedometer, never a refusal nor a second request
    await expect(app.steps.pedometer?.()).resolves.toEqual({ permission: "granted" });
    expect(app.steps.support().needsPermission).toBe(false);
    await app.start();
    expect(app.steps.source).toBe("native");
    expect(app.pedometer.control.calls.filter((call) => call === "requestPermissions")).toHaveLength(1);
  });

  it("Android 7 to 9 named by the user agent: granted from the first read, no dialog at all", async () => {
    const app = appTracker(
      { noRuntimePermission: true },
      { userAgent: "Mozilla/5.0 (Linux; Android 9; SM-G960F Build/PPR1; wv) AppleWebKit/537.36" },
    );
    await expect(app.steps.pedometer?.()).resolves.toEqual({ permission: "granted" });
    expect(app.steps.support().needsPermission).toBe(false);
    await app.start();
    expect(app.steps.source).toBe("native");
    expect(app.pedometer.control.calls).not.toContain("requestPermissions");
  });
});
