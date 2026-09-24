import { describe, expect, it } from "vitest";

import { defaultSettings, sanitizeSettings } from "./settings";
import { nextTargetMs, positionAt, previousTargetMs } from "./position";
import { compilePlan } from "./plan";

import type { CompiledPlan } from "./types";

// Tabata, 1 block, prepare 10 s: prepare [0, 10 s), work 1 [10, 30), rest 1 [30, 40), … work 8 [220, 240)
const TABATA = compilePlan(sanitizeSettings({ ...defaultSettings(), moves: ["burpee"] }));

/** Reference implementation: linear scan. */
function linearIndex(plan: CompiledPlan, planMs: number): number {
  let index = 0;
  for (const interval of plan.intervals) if (interval.startMs <= planMs) index = interval.index;
  return index;
}

describe("positionAt", () => {
  it("starts in the prepare interval", () => {
    expect(positionAt(TABATA, 0)).toEqual({
      index: 0,
      interval: TABATA.intervals[0],
      elapsedInMs: 0,
      remainingMs: 10_000,
      totalRemainingMs: 240_000,
      done: false,
    });
  });

  it("gives an exact boundary to the NEXT interval", () => {
    expect(positionAt(TABATA, 9_999)).toMatchObject({ index: 0, elapsedInMs: 9_999, remainingMs: 1 });
    expect(positionAt(TABATA, 10_000)).toMatchObject({ index: 1, elapsedInMs: 0, remainingMs: 20_000, totalRemainingMs: 230_000 });
    expect(positionAt(TABATA, 29_999)).toMatchObject({ index: 1, remainingMs: 1 });
    expect(positionAt(TABATA, 30_000)).toMatchObject({ index: 2, elapsedInMs: 0, remainingMs: 10_000 });
    expect(positionAt(TABATA, 30_000).interval?.kind).toBe("rest");
    expect(positionAt(TABATA, 239_999)).toMatchObject({ index: 15, remainingMs: 1, totalRemainingMs: 1, done: false });
  });

  it("is done at and past the end", () => {
    for (const planMs of [240_000, 240_001, 10_000_000]) {
      expect(positionAt(TABATA, planMs)).toEqual({
        index: TABATA.intervals.length,
        interval: null,
        elapsedInMs: 0,
        remainingMs: 0,
        totalRemainingMs: 0,
        done: true,
      });
    }
  });

  it("reads invalid or negative positions as 0", () => {
    for (const planMs of [Number.NaN, -1, Number.NEGATIVE_INFINITY]) {
      expect(positionAt(TABATA, planMs)).toMatchObject({ index: 0, elapsedInMs: 0, totalRemainingMs: 240_000, done: false });
    }
    expect(positionAt(TABATA, Number.POSITIVE_INFINITY)).toMatchObject({ index: 0, done: false });
  });

  it("is done for an empty plan", () => {
    const empty: CompiledPlan = { intervals: [], totalMs: 0, workMs: 0, plannedRounds: 0, blocks: 0 };
    expect(positionAt(empty, 0)).toMatchObject({ done: true, interval: null, index: 0 });
  });

  it("matches a linear scan everywhere (binary search)", () => {
    const plan = compilePlan(
      sanitizeSettings({ ...defaultSettings(), format: "hiit", workS: 25, restS: 5, rounds: 7, blocks: 3, blockRestS: 45, warmupS: 120 }),
    );
    for (let planMs = 0; planMs < plan.totalMs; planMs += 250) {
      const position = positionAt(plan, planMs);
      expect(position.index).toBe(linearIndex(plan, planMs));
      expect(position.elapsedInMs + position.remainingMs).toBe(position.interval!.durationMs);
      expect(position.remainingMs).toBeGreaterThan(0);
    }
  });
});

describe("next / previous targets", () => {
  it("next goes to the start of the next interval, and to the end from the last one", () => {
    expect(nextTargetMs(TABATA, 0)).toBe(10_000);
    expect(nextTargetMs(TABATA, 13_000)).toBe(30_000);
    expect(nextTargetMs(TABATA, 30_000)).toBe(40_000);
    expect(nextTargetMs(TABATA, 225_000)).toBe(240_000);
    expect(nextTargetMs(TABATA, 240_000)).toBe(240_000);
  });

  it("previous restarts the current interval after 2 s, else goes to the previous one", () => {
    expect(previousTargetMs(TABATA, 13_000)).toBe(10_000);
    expect(previousTargetMs(TABATA, 12_000)).toBe(0);
    expect(previousTargetMs(TABATA, 10_500)).toBe(0);
    expect(previousTargetMs(TABATA, 31_000)).toBe(10_000);
    expect(previousTargetMs(TABATA, 5_000)).toBe(0);
    expect(previousTargetMs(TABATA, 1_000)).toBe(0);
    expect(previousTargetMs(TABATA, 240_000)).toBe(220_000);
    expect(previousTargetMs(TABATA, 13_000, 5_000)).toBe(0);
  });
});
