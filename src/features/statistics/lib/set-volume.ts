import { timeSetSeconds } from "./time-set-seconds";

interface VolumeSetLike {
  types: string[];
  valuesInt?: number[] | null;
  valuesSec?: number[] | null;
}

/** Value of one column of a set, 0 when the column is missing or the value is not a positive number. */
function columnValue(set: VolumeSetLike, type: "REPS" | "WEIGHT"): number {
  const index = set.types.indexOf(type);
  if (index === -1) return 0;
  const value = set.valuesInt?.[index];
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

/** True when at least one set logs reps: the exercise's volume is then counted in reps, and seconds are left out. */
export function hasRepSets(sets: VolumeSetLike[]): boolean {
  return sets.some((set) => columnValue(set, "REPS") > 0);
}

/**
 * Volume of one completed set: reps × weight, else reps, else the seconds of its TIME column.
 *
 * Seconds count only when `countSeconds` is true, i.e. the exercise has no rep sets in the period (a plank). The HIIT
 * timer saves TIME sets on rep exercises (push-ups, squats): adding their seconds to the reps logged in the builder would
 * sum two units into one number (3 × 12 reps + 8 × 20 s = 196 instead of 36).
 */
export function setVolume(set: VolumeSetLike, countSeconds: boolean): number {
  const reps = columnValue(set, "REPS");
  const weight = columnValue(set, "WEIGHT");
  if (reps > 0 && weight > 0) return reps * weight;
  if (reps > 0) return reps;
  return countSeconds ? timeSetSeconds(set) : 0;
}
