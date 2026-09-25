import { describe, expect, it } from "vitest";

import { readSetValues } from "./set-values";

describe("readSetValues", () => {
  it("reads each value from its own column, whatever the order", () => {
    expect(readSetValues({ types: ["REPS", "WEIGHT"], valuesInt: [8, 60], units: [] })).toEqual({ weight: 60, weightUnit: "kg", reps: 8, seconds: 0 });
    expect(readSetValues({ types: ["WEIGHT", "REPS"], valuesInt: [60, 8], units: ["lbs"] })).toEqual({
      weight: 60,
      weightUnit: "lbs",
      reps: 8,
      seconds: 0,
    });
  });

  it("takes the unit of the WEIGHT column, kg by default", () => {
    // The builder writes the unit at the column index: a unit picked for column 1 leaves a hole (null) at 0
    expect(readSetValues({ types: ["REPS", "WEIGHT"], valuesInt: [5, 100], units: [null, "lbs"] }).weightUnit).toBe("lbs");
    expect(readSetValues({ types: ["REPS", "WEIGHT"], valuesInt: [5, 100], units: ["lbs"] }).weightUnit).toBe("kg");
    expect(readSetValues({ types: ["REPS", "WEIGHT"], valuesInt: [5, 100] }).weightUnit).toBe("kg");
  });

  it("reads TIME as minutes and seconds (HIIT timer, guided bag rounds)", () => {
    expect(readSetValues({ types: ["TIME"], valuesInt: [3], valuesSec: [0], units: [] })).toEqual({ weight: 0, weightUnit: "kg", reps: 0, seconds: 180 });
  });

  it("returns 0, never NaN or a negative value, for empty or broken columns", () => {
    // A weight typed before the reps leaves a hole at the REPS index, read back as null from the local copy
    expect(readSetValues({ types: ["REPS", "WEIGHT"], valuesInt: [null, 40] })).toMatchObject({ weight: 40, reps: 0 });
    expect(readSetValues({ types: ["REPS", "WEIGHT"], valuesInt: [-10, Number.NaN] })).toMatchObject({ weight: 0, reps: 0 });
    expect(readSetValues({ types: ["REPS"], valuesInt: null })).toMatchObject({ weight: 0, reps: 0, seconds: 0 });
    expect(readSetValues({ types: ["BODYWEIGHT"], valuesInt: [] })).toEqual({ weight: 0, weightUnit: "kg", reps: 0, seconds: 0 });
  });
});
