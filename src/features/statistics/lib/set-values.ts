import { timeSetSeconds } from "./time-set-seconds";

import type { WeightUnit } from "@/shared/lib/weight-conversion";

/** A set as the statistics read it: a local copy (JSON, empty columns read back as null) or a server row (Prisma). */
export interface StatisticsSetLike {
  types: readonly string[];
  valuesInt?: readonly (number | null)[] | null;
  valuesSec?: readonly (number | null)[] | null;
  units?: readonly (string | null)[] | null;
}

export interface SetValues {
  /** Value of the WEIGHT column, in `weightUnit`; 0 when the set has no weight. */
  weight: number;
  weightUnit: WeightUnit;
  /** Value of the REPS column; 0 when the set has no reps. */
  reps: number;
  /** Duration of the TIME column (minutes and seconds); 0 when the set has no time. */
  seconds: number;
}

/** A positive finite number, else 0: never NaN (null from JSON) nor a negative value typed in the builder. */
const positive = (value: number | null | undefined): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

/** The weight, reps and seconds of one set, each read from its own column (columns can be in any order). */
export function readSetValues(set: StatisticsSetLike): SetValues {
  const weightIndex = set.types.indexOf("WEIGHT");
  const repsIndex = set.types.indexOf("REPS");
  return {
    weight: weightIndex === -1 ? 0 : positive(set.valuesInt?.[weightIndex]),
    // The unit select of the builder shows kg until another unit is picked (workout-session-set.tsx)
    weightUnit: weightIndex !== -1 && set.units?.[weightIndex] === "lbs" ? "lbs" : "kg",
    reps: repsIndex === -1 ? 0 : positive(set.valuesInt?.[repsIndex]),
    seconds: timeSetSeconds(set),
  };
}
