import { describe, expect, it } from "vitest";

import { MAX_CARRIED_CADENCE_SPM, MAX_CARRIED_PAUSE_MS, createStepCounter } from "./steps";

import type { RunStepRecord, StepSource } from "../types";

const S = 1_000;
const MIN = 60_000;

/** A counter fed in order: `at` in seconds, samples recorded unless `paused`. */
function counter(source: StepSource = "native") {
  const steps = createStepCounter();
  const record = (at: number, total: number, baseline = false): RunStepRecord =>
    baseline ? { kind: "steps", seq: 0, at: at * S, total, source, baseline: true } : { kind: "steps", seq: 0, at: at * S, total, source };
  return {
    steps,
    sample: (at: number, total: number, baseline = false) => steps.sample(record(at, total, baseline), true),
    paused: (at: number, total: number, baseline = false) => steps.sample(record(at, total, baseline), false),
    autoPause: (since: number) => steps.pauseAt(since * S, "auto"),
    autoResume: (since: number) => steps.resumeAt(since * S, "auto"),
    totals: () => steps.totals(),
  };
}

/** Origin at 0 s, then 100 steps by 60 s: the last fresh total before a locked stretch. */
function lockedFrom60s(source: StepSource = "native") {
  const run = counter(source);
  run.sample(0, 0, true);
  run.sample(60, 100);
  return run;
}

describe("step counter: the pedometer's reference across an automatic pause", () => {
  it("carries a reference older than the stop: the next total counts the whole stretch, its paused time not covered", () => {
    const run = lockedFrom60s();
    run.autoPause(120);
    run.autoResume(150);
    run.sample(200, 300);
    expect(run.totals()).toEqual({ source: "native", count: 300, coveredMs: 60 * S + (140 - 30) * S, coveredSteps: 300 });
  });

  it("carries it across several pauses before a fresh total, each pause excluded from the covered time", () => {
    const run = lockedFrom60s();
    run.autoPause(120);
    run.autoResume(150);
    run.autoPause(200);
    run.autoResume(260);
    run.sample(400, 600);
    expect(run.totals()).toEqual({ source: "native", count: 600, coveredMs: 60 * S + (340 - 30 - 60) * S, coveredSteps: 600 });
  });

  it("closes the carried stretch at the restart with the last sample received while paused at or before it", () => {
    const run = lockedFrom60s();
    run.autoPause(120);
    run.paused(130, 250);
    // After the restart's `since`: not the total of that moment
    run.paused(155, 260);
    run.autoResume(150);
    // The sample of 130 s is the reference, dated inside the pause: the next interval covers only the active time
    run.sample(170, 300);
    expect(run.totals()).toEqual({
      source: "native",
      count: 300,
      coveredMs: 60 * S + (70 - 10) * S + (40 - 20) * S,
      coveredSteps: 300,
    });

    // Nothing after the restart: the stretch is closed by the 130 s sample, not by the 155 s one nor left open
    const restored = lockedFrom60s();
    restored.autoPause(120);
    restored.paused(130, 250);
    restored.paused(155, 260);
    restored.autoResume(150);
    restored.steps.breakReference();
    expect(restored.totals()).toEqual({ source: "native", count: 250, coveredMs: 120 * S, coveredSteps: 250 });
  });

  it("never closes it with a paused total below the reference (the counter restarted): the reference stays", () => {
    const run = lockedFrom60s();
    run.autoPause(120);
    run.paused(130, 40);
    run.autoResume(150);
    run.sample(200, 300);
    expect(run.totals()).toMatchObject({ count: 300, coveredMs: 60 * S + 110 * S });
  });

  it(`gives the carry up at the restart beyond ${MAX_CARRIED_PAUSE_MS / MIN} minutes of pause, as before`, () => {
    const exactly = lockedFrom60s();
    exactly.autoPause(120);
    exactly.autoResume(120 + MAX_CARRIED_PAUSE_MS / S);
    exactly.sample(800, 300);
    expect(exactly.totals().count).toBe(300);

    const beyond = lockedFrom60s();
    beyond.autoPause(120);
    beyond.paused(400, 200);
    beyond.autoResume(120 + MAX_CARRIED_PAUSE_MS / S + 1);
    // The last paused sample at or before the restart is the reference, as before run-engine-5
    beyond.sample(800, 300);
    expect(beyond.totals()).toEqual({ source: "native", count: 200, coveredMs: 60 * S + (800 - 721) * S, coveredSteps: 200 });
  });

  it(`counts a stretch spanning a pause up to ${MAX_CARRIED_CADENCE_SPM} steps/min over its active time, drops it above`, () => {
    // 375 steps over 60 + 30 s of active time: exactly that cadence, counted with the walk
    const walked = lockedFrom60s();
    walked.autoPause(120);
    walked.autoResume(150);
    walked.sample(180, 100 + 375);
    expect(walked.totals()).toEqual({ source: "native", count: 475, coveredMs: 150 * S, coveredSteps: 475 });

    // One step more: taken on the spot during the pause, the stretch is neither counted nor covered (as before
    // run-engine-5), its sample the new reference
    const above = lockedFrom60s();
    above.autoPause(120);
    above.autoResume(150);
    above.sample(180, 100 + 376);
    above.sample(185, 486);
    expect(above.totals()).toEqual({ source: "native", count: 110, coveredMs: 65 * S, coveredSteps: 110 });

    // Stopped a second after the last fresh total, then 3 minutes of steps in the house before the finish
    const home = lockedFrom60s();
    home.autoPause(61);
    home.paused(240, 460);
    home.steps.finishAt(241 * S);
    expect(home.totals()).toEqual({ source: "native", count: 100, coveredMs: 60 * S, coveredSteps: 100 });
  });

  it("adds up the pauses of the carried stretch for the bound", () => {
    const run = lockedFrom60s();
    run.autoPause(120);
    run.autoResume(120 + 6 * 60);
    run.autoPause(600);
    run.autoResume(600 + 6 * 60);
    run.sample(1_000, 900);
    expect(run.totals()).toMatchObject({ count: 100, coveredMs: 60 * S });
  });

  it("drops a reference at or after the stop as before (the tracker closed the stretch with a fresh total)", () => {
    const run = counter();
    run.sample(0, 0, true);
    run.sample(120, 200);
    run.autoPause(120);
    run.autoResume(150);
    run.sample(160, 230);
    run.sample(170, 250);
    expect(run.totals()).toEqual({ source: "native", count: 250 - 30, coveredMs: 120 * S + 10 * S, coveredSteps: 220 });
  });

  it("covers only the active time after a reference dated inside a pause (no carry)", () => {
    // A paused sample picked at the restart
    const picked = counter();
    picked.sample(0, 0, true);
    picked.sample(120, 200);
    picked.autoPause(120);
    picked.paused(140, 205);
    picked.autoResume(150);
    picked.sample(160, 230);
    expect(picked.totals()).toEqual({ source: "native", count: 225, coveredMs: 120 * S + (20 - 10) * S, coveredSteps: 225 });

    // A sample written after the restart but dated at an event before its `since`
    const late = counter();
    late.sample(0, 0, true);
    late.sample(120, 200);
    late.autoPause(120);
    late.autoResume(150);
    late.sample(140, 205);
    late.sample(170, 240);
    expect(late.totals()).toEqual({ source: "native", count: 235, coveredMs: 120 * S + (30 - 10) * S, coveredSteps: 235 });
  });

  it("closes the carried stretch at a finish during the pause with the last sample received while paused", () => {
    const run = lockedFrom60s();
    run.autoPause(120);
    run.paused(180, 220);
    run.steps.finishAt(185 * S);
    // The open pause runs up to that sample: covered up to the stop
    expect(run.totals()).toEqual({ source: "native", count: 220, coveredMs: 120 * S, coveredSteps: 220 });

    const withoutSample = lockedFrom60s();
    withoutSample.autoPause(120);
    withoutSample.steps.finishAt(185 * S);
    expect(withoutSample.totals()).toMatchObject({ count: 100, coveredMs: 60 * S });

    const long = lockedFrom60s();
    long.autoPause(120);
    long.paused(120 + MAX_CARRIED_PAUSE_MS / S + 1, 220);
    long.steps.finishAt((121 + MAX_CARRIED_PAUSE_MS / S) * S);
    expect(long.totals()).toMatchObject({ count: 100, coveredMs: 60 * S });
  });

  it("ends the carry at a manual resume, a pause made manual, a restore and a baseline received while paused", () => {
    const resumed = lockedFrom60s();
    resumed.autoPause(120);
    resumed.steps.resumeAt(150 * S, "manual");
    resumed.sample(200, 300);
    expect(resumed.totals()).toMatchObject({ count: 100, coveredMs: 60 * S });

    const manual = lockedFrom60s();
    manual.autoPause(120);
    manual.steps.breakReference();
    manual.paused(180, 220);
    manual.steps.finishAt(185 * S);
    expect(manual.totals()).toMatchObject({ count: 100, coveredMs: 60 * S });

    const restarted = lockedFrom60s();
    restarted.autoPause(120);
    restarted.paused(130, 0, true);
    restarted.paused(140, 20);
    restarted.autoResume(150);
    restarted.sample(160, 40);
    // The baseline's totals: the reference of the restart is the last of them, as before
    expect(restarted.totals()).toEqual({ source: "native", count: 120, coveredMs: 60 * S + (20 - 10) * S, coveredSteps: 120 });
  });

  it("never carries a manual pause", () => {
    const run = lockedFrom60s();
    run.steps.pauseAt(120 * S, "manual");
    run.steps.resumeAt(150 * S, "manual");
    run.sample(200, 300);
    run.sample(205, 310);
    expect(run.totals()).toEqual({ source: "native", count: 110, coveredMs: 65 * S, coveredSteps: 110 });
  });

  it("never carries the motion estimate's reference, nor excludes pauses from its intervals: run-engine-3 numbers", () => {
    const run = lockedFrom60s("motion");
    run.sample(65, 110);
    run.autoPause(120);
    run.paused(140, 205);
    run.autoResume(150);
    run.sample(155, 230);
    run.sample(200, 300);
    // The 60 s and 45 s intervals exceed the motion bound; the 15 s one from the paused sample keeps its paused time
    expect(run.totals()).toEqual({ source: "motion", count: 100 + 10 + 25 + 70, coveredMs: 5 * S + 15 * S, coveredSteps: 35 });
  });
});
