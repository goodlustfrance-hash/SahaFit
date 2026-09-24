import { describe, expect, it } from "vitest";

import {
  compendiumMet,
  estimateHiitCalories,
  GENERIC_WORK_MET,
  HIIT_CALORIE_MODEL,
  type HiitCalorieInput,
  LIGHT_MET,
  MET_BY_CODE,
  REST_MET,
} from "./calories";

import type { HiitSummary, IntervalKind } from "./types";

const MIN = 60_000;
const KG = 70;

const kinds = (values: Partial<Record<IntervalKind, number>>): Record<IntervalKind, number> => ({
  prepare: 0,
  warmup: 0,
  work: 0,
  rest: 0,
  block_rest: 0,
  cooldown: 0,
  ...values,
});

/** kcal per minute at `met` for 70 kg, straight from the Compendium convention (MET × 3.5 × kg / 200). */
const perMinute = (met: number) => (met * 3.5 * KG) / 200;

const metTable: Record<string, number> = { burpee: 8, swing: 9.8, jacks: 7.5 };
const metOf = (move: string) => metTable[move] ?? null;

const thirtyMinutesAt8Met: HiitCalorieInput = { perKind: kinds({ work: 30 * MIN }), perMove: [{ move: "burpee", effortMs: 30 * MIN }] };

const expectNoNaN = (estimate: ReturnType<typeof estimateHiitCalories>) => {
  for (const value of [estimate.totalKcal, estimate.activeKcal]) {
    if (value === null) continue;
    expect(Number.isFinite(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(0);
  }
};

describe("estimateHiitCalories", () => {
  it("gives exactly 294 total kcal and 257.25 active kcal for 70 kg, 8 MET, 30 minutes of work", () => {
    // Both products are exact in binary floating point (checked), so toBe holds; mixed phases below use toBeCloseTo
    expect(estimateHiitCalories(thirtyMinutesAt8Met, metOf, KG)).toEqual({
      status: "estimated",
      reason: null,
      totalKcal: 294,
      activeKcal: 257.25,
      model: "compendium-hiit-v1",
    });
    const estimate = estimateHiitCalories(thirtyMinutesAt8Met, metOf, KG);
    expect(estimate.totalKcal).toBe(294);
    expect(estimate.activeKcal).toBe(257.25);
    expect(estimate.model).toBe(HIIT_CALORIE_MODEL);
  });

  it("excludes the prepare countdown", () => {
    const withPrepare = { ...thirtyMinutesAt8Met, perKind: kinds({ work: 30 * MIN, prepare: 15_000 }) };
    const estimate = estimateHiitCalories(withPrepare, metOf, KG);
    expect(estimate.totalKcal).toBe(294);
    expect(estimate.activeKcal).toBe(257.25);
  });

  it("excludes pauses: a full summary with a long pause gives the same numbers", () => {
    const summary: HiitSummary = {
      elapsedMs: 3 * 60 * MIN,
      activeMs: 30 * MIN,
      pausedMs: 2.5 * 60 * MIN,
      effortMs: 30 * MIN,
      restMs: 0,
      warmupMs: 0,
      cooldownMs: 0,
      roundsCompleted: 1,
      roundsPlanned: 1,
      completedPlan: true,
      perMove: [{ move: "burpee", effortMs: 30 * MIN, sets: [{ plannedMs: 30 * MIN, doneMs: 30 * MIN }] }],
      perKind: kinds({ work: 30 * MIN, prepare: 10_000 }),
    };
    const estimate = estimateHiitCalories(summary, metOf, KG);
    expect(estimate.totalKcal).toBe(294);
    expect(estimate.activeKcal).toBe(257.25);
  });

  it("counts rest and block rest at standing quietly, warm-up and cool-down at light calisthenics", () => {
    const input: HiitCalorieInput = {
      perKind: kinds({ work: 30 * MIN, rest: 6 * MIN, block_rest: 4 * MIN, warmup: 3 * MIN, cooldown: 2 * MIN }),
      perMove: [{ move: "burpee", effortMs: 30 * MIN }],
    };
    const estimate = estimateHiitCalories(input, metOf, KG);
    const total = 294 + perMinute(REST_MET.value) * 10 + perMinute(LIGHT_MET.value) * 5;
    const active = 257.25 + perMinute(REST_MET.value - 1) * 10 + perMinute(LIGHT_MET.value - 1) * 5;
    expect(estimate.status).toBe("estimated");
    // Several phases are summed, so the last bits of the float sum may differ from the closed form
    expect(estimate.totalKcal).toBeCloseTo(total, 9);
    expect(estimate.activeKcal).toBeCloseTo(active, 9);
    // 294 + 15.925 (10 min at 1.3 MET) + 17.15 (5 min at 2.8 MET)
    expect(estimate.totalKcal).toBeCloseTo(327.075, 9);
  });

  it("uses the MET of each move for its own effort time", () => {
    const input: HiitCalorieInput = {
      perKind: kinds({ work: 20 * MIN }),
      perMove: [
        { move: "burpee", effortMs: 10 * MIN },
        { move: "swing", effortMs: 10 * MIN },
      ],
    };
    const estimate = estimateHiitCalories(input, metOf, KG);
    expect(estimate.totalKcal).toBeCloseTo(perMinute(8) * 10 + perMinute(9.8) * 10, 9);
    expect(estimate.activeKcal).toBeCloseTo(perMinute(7) * 10 + perMinute(8.8) * 10, 9);
  });

  it("falls back to the generic vigorous calisthenics MET for a move without a usable MET", () => {
    const generic = estimateHiitCalories(
      { perKind: kinds({ work: 10 * MIN }), perMove: [{ move: "jacks", effortMs: 10 * MIN }] },
      () => GENERIC_WORK_MET.value,
      KG,
    );
    for (const bad of [null, undefined, Number.NaN, 0, -3, Number.POSITIVE_INFINITY]) {
      const estimate = estimateHiitCalories(
        { perKind: kinds({ work: 10 * MIN }), perMove: [{ move: "unknown", effortMs: 10 * MIN }] },
        () => bad,
        KG,
      );
      expect(estimate).toEqual(generic);
    }
    expect(generic.totalKcal).toBeCloseTo(perMinute(7.5) * 10, 9);
  });

  it("still counts work time that no move accounts for, at the generic MET", () => {
    const estimate = estimateHiitCalories({ perKind: kinds({ work: 10 * MIN }), perMove: [] }, metOf, KG);
    expect(estimate.status).toBe("estimated");
    expect(estimate.totalKcal).toBeCloseTo(perMinute(GENERIC_WORK_MET.value) * 10, 9);

    const partly = estimateHiitCalories({ perKind: kinds({ work: 10 * MIN }), perMove: [{ move: "swing", effortMs: 4 * MIN }] }, metOf, KG);
    expect(partly.totalKcal).toBeCloseTo(perMinute(9.8) * 4 + perMinute(GENERIC_WORK_MET.value) * 6, 9);
  });

  it("keeps the per-move time when it exceeds the work total, without counting it twice", () => {
    const estimate = estimateHiitCalories(
      { perKind: kinds({ work: 5 * MIN }), perMove: [{ move: "burpee", effortMs: 30 * MIN }] },
      metOf,
      KG,
    );
    expect(estimate.totalKcal).toBe(294);
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["0", 0],
    ["NaN", Number.NaN],
    ["negative", -70],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["-Infinity", Number.NEGATIVE_INFINITY],
  ])("is unavailable without a usable weight (%s), never with a default weight", (_label, weight) => {
    expect(estimateHiitCalories(thirtyMinutesAt8Met, metOf, weight)).toEqual({
      status: "unavailable",
      reason: "no_weight",
      totalKcal: null,
      activeKcal: null,
      model: HIIT_CALORIE_MODEL,
    });
  });

  it("is unavailable when no work was done, even with warm-up and rests", () => {
    const expected = { status: "unavailable", reason: "no_effort", totalKcal: null, activeKcal: null, model: HIIT_CALORIE_MODEL };
    expect(estimateHiitCalories({ perKind: kinds({}), perMove: [] }, metOf, KG)).toEqual(expected);
    expect(estimateHiitCalories({ perKind: kinds({ prepare: 10_000 }), perMove: [{ move: "burpee", effortMs: 0 }] }, metOf, KG)).toEqual(
      expected,
    );
    expect(estimateHiitCalories({ perKind: kinds({ warmup: 3 * MIN, rest: MIN, cooldown: 2 * MIN }), perMove: [] }, metOf, KG)).toEqual(
      expected,
    );
    expect(estimateHiitCalories({ perKind: {}, perMove: [] }, metOf, KG)).toEqual(expected);
  });

  it("reports the missing weight first when there is neither weight nor effort", () => {
    expect(estimateHiitCalories({ perKind: kinds({}), perMove: [] }, metOf, null).reason).toBe("no_weight");
  });

  it("treats corrupted durations as nothing lived and never returns NaN, Infinity or a negative number", () => {
    const garbage = [Number.NaN, -MIN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, "12" as unknown as number];
    for (const bad of garbage) {
      const input: HiitCalorieInput = {
        perKind: kinds({ work: 30 * MIN, rest: bad, block_rest: bad, warmup: bad, cooldown: bad, prepare: bad }),
        perMove: [
          { move: "burpee", effortMs: 30 * MIN },
          { move: "swing", effortMs: bad },
        ],
      };
      const estimate = estimateHiitCalories(input, metOf, KG);
      expect(estimate.totalKcal).toBe(294);
      expect(estimate.activeKcal).toBe(257.25);
    }
    for (const bad of garbage) {
      const estimate = estimateHiitCalories({ perKind: kinds({ work: bad }), perMove: [{ move: "burpee", effortMs: bad }] }, metOf, KG);
      expect(estimate.reason).toBe("no_effort");
      expectNoNaN(estimate);
    }
  });

  it("never lets an overflow reach the UI as Infinity", () => {
    const huge = Number.MAX_VALUE;
    const estimate = estimateHiitCalories({ perKind: kinds({ work: huge }), perMove: [] }, metOf, huge);
    expect(estimate.status).toBe("unavailable");
    expect(estimate.totalKcal).toBeNull();
    expect(estimate.activeKcal).toBeNull();
  });

  it("never returns NaN across weights, METs and durations", () => {
    for (const weight of [null, 0, 1, 45.5, 70, 180, Number.NaN]) {
      for (const met of [null, 0, 0.5, 1, 1.3, 11, Number.NaN]) {
        for (const ms of [0, 1, 20_000, 30 * MIN, -1, Number.NaN]) {
          const estimate = estimateHiitCalories(
            { perKind: kinds({ work: ms, rest: ms, warmup: ms }), perMove: [{ move: "x", effortMs: ms }] },
            () => met,
            weight,
          );
          expectNoNaN(estimate);
          if (estimate.status === "estimated") expect(estimate.activeKcal!).toBeLessThanOrEqual(estimate.totalKcal!);
        }
      }
    }
  });
});

describe("Compendium MET table", () => {
  it("pins the values verified on pacompendium.com (2024 Adult Compendium)", () => {
    expect(REST_MET).toEqual({ value: 1.3, code: "07040" });
    expect(LIGHT_MET).toEqual({ value: 2.8, code: "02024" });
    expect(GENERIC_WORK_MET).toEqual({ value: 7.5, code: "02020" });
    expect(MET_BY_CODE["02214"].met).toBe(11);
    expect(MET_BY_CODE["02058"].met).toBe(9.8);
    expect(MET_BY_CODE["15551"].met).toBe(11.8);
  });

  it("has a 5-digit code, a finite positive MET and a label on every row", () => {
    for (const [code, row] of Object.entries(MET_BY_CODE)) {
      expect(code).toMatch(/^\d{5}$/);
      expect(Number.isFinite(row.met) && row.met > 0).toBe(true);
      expect(row.label.length).toBeGreaterThan(0);
    }
  });

  it("builds MetRef values from the table", () => {
    expect(compendiumMet("02058")).toEqual({ value: 9.8, code: "02058" });
  });
});
