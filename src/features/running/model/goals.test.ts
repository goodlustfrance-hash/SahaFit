import { describe, expect, it } from "vitest";

import { goalMilestones, goalProgress } from "./goals";

describe("goalProgress", () => {
  it("returns null without a usable goal", () => {
    expect(goalProgress(null, { distanceM: 100, activeMs: 1000 })).toBeNull();
    expect(goalProgress({ type: "distance", meters: 0 }, { distanceM: 100, activeMs: 1000 })).toBeNull();
    expect(goalProgress({ type: "duration", ms: Number.NaN }, { distanceM: 100, activeMs: 1000 })).toBeNull();
    expect(goalProgress({ type: "duration", ms: -5 }, { distanceM: 100, activeMs: 1000 })).toBeNull();
  });

  it("measures a distance goal on the counted distance", () => {
    expect(goalProgress({ type: "distance", meters: 10_000 }, { distanceM: 2_500, activeMs: 900_000 })).toEqual({
      ratio: 0.25,
      remaining: 7_500,
      reached: false,
    });
  });

  it("measures a distance goal on the live distance when the summary has one (never below the counted distance)", () => {
    // Standing at 400 m: 384 m committed, 400 m run (the last chord is not committed while the runner stands)
    expect(goalProgress({ type: "distance", meters: 400 }, { distanceM: 384, liveDistanceM: 400, activeMs: 100_000 })).toEqual({
      ratio: 1,
      remaining: 0,
      reached: true,
    });
    expect(goalProgress({ type: "distance", meters: 400 }, { distanceM: 384, liveDistanceM: Number.NaN, activeMs: 0 })?.remaining).toBe(16);
    expect(goalProgress({ type: "distance", meters: 400 }, { distanceM: 390, liveDistanceM: 380, activeMs: 0 })?.remaining).toBe(10);
  });

  it("measures a duration goal on the active time", () => {
    expect(goalProgress({ type: "duration", ms: 1_800_000 }, { distanceM: 0, activeMs: 900_000 })).toEqual({
      ratio: 0.5,
      remaining: 900_000,
      reached: false,
    });
  });

  it("caps the ratio at 1 once reached and never returns a negative remainder", () => {
    expect(goalProgress({ type: "distance", meters: 5_000 }, { distanceM: 6_200, activeMs: 0 })).toEqual({
      ratio: 1,
      remaining: 0,
      reached: true,
    });
  });

  it("treats invalid summary values as nothing done", () => {
    expect(goalProgress({ type: "distance", meters: 5_000 }, { distanceM: Number.NaN, activeMs: 0 })).toEqual({
      ratio: 0,
      remaining: 5_000,
      reached: false,
    });
  });
});

describe("goalMilestones", () => {
  it("announces a crossed mark once", () => {
    expect(goalMilestones(0.2, 0.25)).toEqual([25]);
    expect(goalMilestones(0.25, 0.3)).toEqual([]);
    expect(goalMilestones(0.74, 0.76)).toEqual([75]);
    expect(goalMilestones(0.99, 1)).toEqual([100]);
    expect(goalMilestones(1, 1)).toEqual([]);
  });

  it("returns only the last mark when several are crossed at once", () => {
    expect(goalMilestones(0.1, 0.8)).toEqual([75]);
    expect(goalMilestones(0, 1)).toEqual([100]);
  });

  it("announces nothing on the first evaluation or with invalid ratios", () => {
    expect(goalMilestones(null, 0.6)).toEqual([]);
    expect(goalMilestones(Number.NaN, 0.6)).toEqual([]);
    expect(goalMilestones(0.2, Number.NaN)).toEqual([]);
    expect(goalMilestones(0.6, 0.2)).toEqual([]);
  });
});
