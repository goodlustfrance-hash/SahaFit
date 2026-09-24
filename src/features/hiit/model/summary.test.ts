import { describe, expect, it } from "vitest";

import { livedPasses, livedSegments, summarizeRun } from "./summary";
import { defaultSettings, sanitizeSettings } from "./settings";
import { finishRun, pauseRun, planPosition, resumeRun, seekRun, startRun, tickRun } from "./session";
import { nextTargetMs, previousTargetMs } from "./position";
import { compilePlan } from "./plan";

import type { HiitRun, HiitSettings, HiitSummary } from "./types";

const T0 = 1_700_000_000_000;
const at = (ms: number) => T0 + ms;
const settingsOf = (patch: Partial<HiitSettings>) => sanitizeSettings({ ...defaultSettings(), ...patch });
// Tabata, 1 block, prepare 10 s: prepare [0, 10 s), work r = [10 + 30(r-1), 30 + 30(r-1)), 240 s in total
const TABATA = settingsOf({ moves: ["burpee"] });
const PLAN = compilePlan(TABATA);
const start = (settings: HiitSettings = TABATA) => startRun(settings, {}, T0, "hiit-1");
const planMsOf = (run: HiitRun, now: number) => planPosition(run, PLAN, now);

function expectSane(summary: HiitSummary) {
  const numbers = [
    summary.elapsedMs,
    summary.activeMs,
    summary.pausedMs,
    summary.effortMs,
    summary.restMs,
    summary.warmupMs,
    summary.cooldownMs,
    summary.roundsCompleted,
    summary.roundsPlanned,
    ...Object.values(summary.perKind),
    ...summary.perMove.flatMap((move) => [move.effortMs, ...move.sets.flatMap((set) => [set.plannedMs, set.doneMs])]),
  ];
  for (const value of numbers) {
    expect(Number.isFinite(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(0);
  }
  expect(summary.perMove.reduce((sum, move) => sum + move.effortMs, 0)).toBeLessThanOrEqual(summary.effortMs);
  expect(summary.roundsCompleted).toBeLessThanOrEqual(summary.roundsPlanned);
}

describe("summarizeRun", () => {
  it("summarizes a Tabata done without a pause", () => {
    const run = tickRun(start(), PLAN, at(240_500));
    const summary = summarizeRun(run, PLAN, at(999_999));
    expect(summary).toMatchObject({
      elapsedMs: 240_000,
      activeMs: 230_000,
      pausedMs: 0,
      effortMs: 160_000,
      restMs: 70_000,
      warmupMs: 0,
      cooldownMs: 0,
      roundsCompleted: 8,
      roundsPlanned: 8,
      completedPlan: true,
    });
    expect(summary.perKind).toEqual({ prepare: 10_000, warmup: 0, work: 160_000, rest: 70_000, block_rest: 0, cooldown: 0 });
    expect(summary.perMove).toEqual([
      { move: "burpee", effortMs: 160_000, sets: Array.from({ length: 8 }, () => ({ plannedMs: 20_000, doneMs: 20_000 })) },
    ]);
    expectSane(summary);
  });

  it("counts pauses in the elapsed time only", () => {
    let run = pauseRun(start(), at(50_000));
    run = resumeRun(run, at(110_000));
    run = tickRun(run, PLAN, at(301_000));
    const summary = summarizeRun(run, PLAN, at(400_000));
    expect(summary).toMatchObject({ elapsedMs: 300_000, pausedMs: 60_000, activeMs: 230_000, effortMs: 160_000, roundsCompleted: 8 });
    expectSane(summary);
  });

  it("excludes the prepare countdown from the active time", () => {
    const run = finishRun(start(), PLAN, at(8_000));
    const summary = summarizeRun(run, PLAN, at(8_000));
    expect(summary).toMatchObject({ elapsedMs: 8_000, activeMs: 0, pausedMs: 0, effortMs: 0, roundsCompleted: 0, completedPlan: false });
    expect(summary.perKind.prepare).toBe(8_000);
    expect(summary.perMove).toEqual([]);
  });

  it("counts a round only when its work interval was lived in full", () => {
    // Stops 15 s into work 1
    let summary = summarizeRun(finishRun(start(), PLAN, at(25_000)), PLAN, at(25_000));
    expect(summary).toMatchObject({ effortMs: 15_000, roundsCompleted: 0, activeMs: 15_000 });
    expect(summary.perMove[0].sets).toEqual([{ plannedMs: 20_000, doneMs: 15_000 }]);
    // Stops exactly at the end of work 1
    summary = summarizeRun(finishRun(start(), PLAN, at(30_000)), PLAN, at(30_000));
    expect(summary).toMatchObject({ effortMs: 20_000, roundsCompleted: 1 });
    // Stops 1 ms before
    summary = summarizeRun(finishRun(start(), PLAN, at(29_999)), PLAN, at(29_999));
    expect(summary.roundsCompleted).toBe(0);
  });

  it("does not count a skipped work (next) as a round", () => {
    let run = start();
    // 5 s into work 1, "next" → rest 1
    run = seekRun(run, PLAN, at(15_000), nextTargetMs(PLAN, planMsOf(run, at(15_000))));
    run = tickRun(run, PLAN, at(1_000_000));
    const summary = summarizeRun(run, PLAN, at(1_000_000));
    expect(summary.roundsCompleted).toBe(7);
    expect(summary.completedPlan).toBe(false);
    expect(summary.effortMs).toBe(5_000 + 7 * 20_000);
    expect(summary.perMove[0].sets[0]).toEqual({ plannedMs: 20_000, doneMs: 5_000 });
    expect(summary.perMove[0].sets).toHaveLength(8);
    expectSane(summary);
  });

  it("sums the overlaps when going back (the effort was made twice)", () => {
    let run = start();
    // 15 s into work 1, "previous" restarts it; it is then done in full
    run = seekRun(run, PLAN, at(25_000), previousTargetMs(PLAN, planMsOf(run, at(25_000))));
    run = finishRun(run, PLAN, at(45_000));
    const summary = summarizeRun(run, PLAN, at(45_000));
    expect(summary.effortMs).toBe(35_000);
    expect(summary.roundsCompleted).toBe(1);
    expect(summary.perMove[0].sets).toEqual([
      { plannedMs: 20_000, doneMs: 15_000 },
      { plannedMs: 20_000, doneMs: 20_000 },
    ]);
    // Prepare once (10 s), work 15 + 20 s: the rest was never reached
    expect(summary.activeMs).toBe(35_000);
    expect(summary.pausedMs).toBe(0);
    expect(summary.elapsedMs).toBe(45_000);
  });

  it("sums overlaps over several intervals and counts a round once even when done twice", () => {
    let run = start();
    // Works 1 and 2 done in full, then back to the start of work 1 and both again
    run = seekRun(run, PLAN, at(70_000), 10_000);
    run = finishRun(run, PLAN, at(130_000));
    const summary = summarizeRun(run, PLAN, at(130_000));
    expect(summary.effortMs).toBe(80_000);
    expect(summary.restMs).toBe(40_000);
    expect(summary.roundsCompleted).toBe(2);
    expect(summary.perMove[0].sets).toHaveLength(4);
    expect(summary.activeMs).toBe(120_000);
  });

  it("summarizes a running run up to now", () => {
    const run = start();
    const summary = summarizeRun(run, PLAN, at(35_000));
    expect(summary).toMatchObject({ elapsedMs: 35_000, effortMs: 20_000, restMs: 5_000, roundsCompleted: 1, activeMs: 25_000 });
    expect(summarizeRun(pauseRun(run, at(35_000)), PLAN, at(95_000))).toMatchObject({ elapsedMs: 95_000, pausedMs: 60_000 });
  });

  it("lists moves in the order they were first lived and splits block rest, warm-up and cool-down", () => {
    const settings = settingsOf({
      format: "hiit",
      exerciseMode: "alternate",
      workS: 30,
      restS: 15,
      rounds: 4,
      blocks: 2,
      blockRestS: 60,
      prepareS: 5,
      warmupS: 120,
      cooldownS: 120,
      moves: ["squat", "pushup", "burpee", "plank"],
    });
    const plan = compilePlan(settings);
    const run = tickRun(start(settings), plan, at(plan.totalMs + 10));
    const summary = summarizeRun(run, plan, at(plan.totalMs + 10));
    expect(summary.perMove.map((move) => [move.move, move.effortMs, move.sets.length])).toEqual([
      ["squat", 60_000, 2],
      ["pushup", 60_000, 2],
      ["burpee", 60_000, 2],
      ["plank", 60_000, 2],
    ]);
    expect(summary).toMatchObject({
      warmupMs: 120_000,
      cooldownMs: 120_000,
      restMs: 6 * 15_000 + 60_000,
      effortMs: 240_000,
      roundsCompleted: 8,
      roundsPlanned: 8,
      completedPlan: true,
    });
    expect(summary.perKind.block_rest).toBe(60_000);
    expect(summary.activeMs).toBe(plan.totalMs - 5_000);
    expectSane(summary);
  });

  it("stays finite and non-negative for random sequences of controls", () => {
    let seed = 42;
    const random = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    for (let trial = 0; trial < 50; trial++) {
      let run: HiitRun = start();
      let now = T0;
      for (let step = 0; step < 20 && run.status !== "finished"; step++) {
        now += Math.floor(random() * 30_000);
        const planMs = planMsOf(run, now);
        const action = random();
        if (action < 0.2) run = pauseRun(run, now, PLAN);
        else if (action < 0.4) run = resumeRun(run, now, PLAN);
        else if (action < 0.6) run = seekRun(run, PLAN, now, nextTargetMs(PLAN, planMs));
        else if (action < 0.8) run = seekRun(run, PLAN, now, previousTargetMs(PLAN, planMs));
        else run = tickRun(run, PLAN, now);
      }
      run = finishRun(run, PLAN, now + 1_000);
      const summary = summarizeRun(run, PLAN, now + 1_000);
      expectSane(summary);
      // Plan time lived never exceeds the wall time between the start and the end
      const lived = Object.values(summary.perKind).reduce((sum, value) => sum + value, 0);
      expect(lived).toBeLessThanOrEqual(summary.elapsedMs);
    }
  });
});

describe("livedSegments / livedPasses", () => {
  it("merges segments that touch and ignores empty or invalid ones", () => {
    const run: HiitRun = {
      ...finishRun(start(), PLAN, at(30_000)),
      lived: [
        { from: 0, to: 10_000 },
        { from: 10_000, to: 30_000 },
        { from: 50_000, to: 50_000 },
        { from: Number.NaN, to: 3 },
        { from: 200_000, to: 900_000 },
      ],
    };
    expect(livedSegments(run, PLAN, at(30_000))).toEqual([
      { from: 0, to: 30_000 },
      { from: 200_000, to: 240_000 },
    ]);
    expect(livedPasses(run, PLAN, at(30_000))).toEqual([
      { index: 0, doneMs: 10_000 },
      { index: 1, doneMs: 20_000 },
      // Work 7 is [190 s, 210 s), rest 7 [210 s, 220 s), work 8 [220 s, 240 s)
      { index: 13, doneMs: 10_000 },
      { index: 14, doneMs: 10_000 },
      { index: 15, doneMs: 20_000 },
    ]);
  });
});
