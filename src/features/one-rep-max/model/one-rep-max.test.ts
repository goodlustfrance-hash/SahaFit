import { describe, expect, it } from "vitest";

import { estimateOneRepMax, ONE_REP_MAX_FORMULAS, percentTable, roundLoad } from "./one-rep-max";

describe("one-rep max", () => {
  it("is the load itself for a single repetition", () => {
    const estimate = estimateOneRepMax(100, 1)!;
    expect(estimate.oneRepMax).toBe(100);
    for (const formula of ONE_REP_MAX_FORMULAS) expect(estimate.byFormula[formula]).toBe(100);
  });

  it("averages the equations for several repetitions", () => {
    const estimate = estimateOneRepMax(100, 5)!;
    expect(estimate.byFormula.epley).toBeCloseTo(116.67, 1);
    expect(estimate.byFormula.brzycki).toBeCloseTo(112.5, 1);
    expect(estimate.oneRepMax).toBeGreaterThan(112);
    expect(estimate.oneRepMax).toBeLessThan(118);
  });

  it("refuses a load or repetitions out of range", () => {
    expect(estimateOneRepMax(0, 5)).toBeNull();
    expect(estimateOneRepMax(100, 0)).toBeNull();
    expect(estimateOneRepMax(100, 16)).toBeNull();
    expect(estimateOneRepMax(100, 2.5)).toBeNull();
  });

  it("rounds loads to 0.5 kg or 1 lb", () => {
    expect(roundLoad(81.3, "kg")).toBe(81.5);
    expect(roundLoad(81.2, "kg")).toBe(81);
    expect(roundLoad(180.6, "lb")).toBe(181);
  });

  it("lists the loads from 100 % to 50 % with their goal", () => {
    const table = percentTable(120, "kg");
    expect(table[0]).toEqual({ percent: 100, reps: 1, load: 120, goal: "strength" });
    expect(table.find((row) => row.percent === 75)).toEqual({ percent: 75, reps: 10, load: 90, goal: "hypertrophy" });
    expect(table[table.length - 1]).toMatchObject({ percent: 50, load: 60, goal: "endurance" });
  });
});
