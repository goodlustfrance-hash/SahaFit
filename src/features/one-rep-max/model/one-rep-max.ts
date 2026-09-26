/**
 * One-rep max (1RM): the heaviest load lifted once, estimated from a set of several repetitions. Seven common
 * equations; the estimate is their average (they agree up to about 10 repetitions and drift apart beyond). Pure
 * functions, units free (kg or lb alike).
 */

export const ONE_REP_MAX_FORMULAS = ["epley", "brzycki", "lombardi", "mayhew", "oconner", "wathan", "lander"] as const;
export type OneRepMaxFormula = (typeof ONE_REP_MAX_FORMULAS)[number];

export const REPS_RANGE = { min: 1, max: 15 } as const;
/** Above this many repetitions the estimate becomes rough. */
export const ACCURATE_REPS = 10;

const EQUATIONS: Record<OneRepMaxFormula, (weight: number, reps: number) => number> = {
  epley: (w, r) => w * (1 + r / 30),
  brzycki: (w, r) => (w * 36) / (37 - r),
  lombardi: (w, r) => w * r ** 0.1,
  mayhew: (w, r) => (100 * w) / (52.2 + 41.9 * Math.exp(-0.055 * r)),
  oconner: (w, r) => w * (1 + 0.025 * r),
  wathan: (w, r) => (100 * w) / (48.8 + 53.8 * Math.exp(-0.075 * r)),
  lander: (w, r) => (100 * w) / (101.3 - 2.67123 * r),
};

export interface OneRepMaxEstimate {
  /** Average of the equations (the load itself for a single repetition). */
  oneRepMax: number;
  byFormula: Record<OneRepMaxFormula, number>;
}

export function estimateOneRepMax(weight: number, reps: number): OneRepMaxEstimate | null {
  if (!(weight > 0) || !Number.isInteger(reps) || reps < REPS_RANGE.min || reps > REPS_RANGE.max) return null;
  const byFormula = Object.fromEntries(
    ONE_REP_MAX_FORMULAS.map((formula) => [formula, reps === 1 ? weight : EQUATIONS[formula](weight, reps)]),
  ) as Record<OneRepMaxFormula, number>;
  const values = Object.values(byFormula);
  return { oneRepMax: values.reduce((sum, value) => sum + value, 0) / values.length, byFormula };
}

/** A load rounded to what can be put on a bar: 0.5 kg or 1 lb. */
export function roundLoad(load: number, unit: "kg" | "lb"): number {
  const step = unit === "kg" ? 0.5 : 1;
  return Math.round(load / step) * step;
}

export type TrainingGoal = "strength" | "hypertrophy" | "endurance";

export interface PercentRow {
  percent: number;
  /** Repetitions usually possible at that load. */
  reps: number;
  load: number;
  goal: TrainingGoal;
}

/** Usual repetitions at each share of the 1RM (training charts). */
const PERCENT_REPS: [number, number][] = [
  [100, 1],
  [95, 2],
  [90, 4],
  [85, 6],
  [80, 8],
  [75, 10],
  [70, 12],
  [65, 15],
  [60, 20],
  [55, 24],
  [50, 30],
];

const goalOf = (percent: number): TrainingGoal => (percent >= 85 ? "strength" : percent >= 67 ? "hypertrophy" : "endurance");

/** Loads from 100 % down to 50 % of the 1RM, with the repetitions and the training goal of each. */
export function percentTable(oneRepMax: number, unit: "kg" | "lb"): PercentRow[] {
  return PERCENT_REPS.map(([percent, reps]) => ({
    percent,
    reps,
    load: roundLoad((oneRepMax * percent) / 100, unit),
    goal: goalOf(percent),
  }));
}
