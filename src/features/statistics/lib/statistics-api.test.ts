import { describe, expect, it } from "vitest";

import { ONE_REP_MAX_FORMULA, toOneRepMax, toVolume, toWeightProgression, volumeUnit } from "./statistics-api";

import type { ExerciseProgress } from "./exercise-progress";

const monday = (day: number) => new Date(2026, 8, day).toISOString();

const progress = (overrides: Partial<ExerciseProgress>): ExerciseProgress => ({
  metric: "weight",
  best: [],
  oneRepMax: [],
  weeks: [],
  sessionCount: 0,
  ...overrides,
});

describe("statistics API shapes", () => {
  it("names the 1RM formula actually used", () => {
    expect(ONE_REP_MAX_FORMULA.formula).toBe("Epley");
  });

  it("sends a weight progression only for an exercise logged with a weight", () => {
    const best = [{ date: monday(21), value: 110 }];
    expect(toWeightProgression(progress({ best }))).toEqual([{ date: monday(21), weight: 110 }]);
    // Reps of a bodyweight exercise are not weights
    expect(toWeightProgression(progress({ metric: "reps", best }))).toEqual([]);
  });

  it("maps the 1RM points", () => {
    expect(toOneRepMax(progress({ oneRepMax: [{ date: monday(21), value: 122.5 }] }))).toEqual([
      { date: monday(21), estimatedOneRepMax: 122.5 },
    ]);
  });

  it("keeps the weeks with sets, labelled with their ISO week", () => {
    const weeks = [
      { weekStart: monday(14), value: 0, sets: 0 },
      { weekStart: monday(21), value: 1355, sets: 3 },
    ];
    expect(toVolume(progress({ weeks }))).toEqual([{ week: "2026-W39", weekStart: monday(21), totalVolume: 1355, setCount: 3 }]);
  });

  it("gives the unit of the volume", () => {
    expect(volumeUnit("weight")).toBe("kg");
    expect(volumeUnit("reps")).toBe("reps");
    expect(volumeUnit("time")).toBe("seconds");
    expect(volumeUnit(null)).toBeNull();
  });
});
