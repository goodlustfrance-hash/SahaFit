import { describe, expect, it } from "vitest";

import { hasRepSets, setVolume } from "./set-volume";

const repSet = (reps: number) => ({ types: ["REPS", "WEIGHT"], valuesInt: [reps], valuesSec: [] });
const weightedSet = (reps: number, weight: number) => ({ types: ["REPS", "WEIGHT"], valuesInt: [reps, weight], valuesSec: [] });
// The HIIT timer saves each completed interval as a TIME set: minutes in valuesInt, seconds in valuesSec
const timeSet = (seconds: number) => ({ types: ["TIME"], valuesInt: [Math.floor(seconds / 60)], valuesSec: [seconds % 60] });

const totalVolume = (sets: Parameters<typeof setVolume>[0][]) => {
  const countSeconds = !hasRepSets(sets);
  return sets.reduce((sum, set) => sum + setVolume(set, countSeconds), 0);
};

describe("setVolume", () => {
  it("never adds HIIT seconds to the reps of the same exercise", () => {
    const pushUps = [repSet(12), repSet(12), repSet(12), ...Array.from({ length: 8 }, () => timeSet(20))];
    expect(totalVolume(pushUps)).toBe(36);
  });

  it("counts seconds for an exercise logged only by time", () => {
    expect(totalVolume(Array.from({ length: 8 }, () => timeSet(20)))).toBe(160);
    expect(totalVolume([timeSet(60), timeSet(90)])).toBe(150);
  });

  it("uses reps × weight, else reps", () => {
    expect(setVolume(weightedSet(10, 40), false)).toBe(400);
    expect(setVolume(repSet(15), false)).toBe(15);
  });

  it("returns 0, never NaN or negative, for empty or broken sets", () => {
    expect(setVolume({ types: ["REPS", "WEIGHT"], valuesInt: [], valuesSec: [] }, true)).toBe(0);
    expect(setVolume({ types: ["REPS"], valuesInt: null }, true)).toBe(0);
    expect(setVolume({ types: ["REPS", "WEIGHT"], valuesInt: [-10, -40] }, true)).toBe(0);
    expect(setVolume({ types: ["REPS"], valuesInt: [Number.NaN] }, true)).toBe(0);
    expect(setVolume({ types: ["TIME"], valuesInt: [Number.NaN], valuesSec: [-5] }, true)).toBe(0);
  });
});

describe("hasRepSets", () => {
  it("ignores sets with a REPS column but no reps entered", () => {
    expect(hasRepSets([{ types: ["REPS", "WEIGHT"], valuesInt: [] }, timeSet(20)])).toBe(false);
    expect(hasRepSets([repSet(1)])).toBe(true);
    expect(hasRepSets([])).toBe(false);
  });
});
