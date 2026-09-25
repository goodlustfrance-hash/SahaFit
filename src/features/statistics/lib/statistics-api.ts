import { isoWeekLabel } from "./calendar";

import type { OneRepMaxPoint, VolumePoint, WeightProgressionPoint } from "@/shared/types/statistics.types";
import type { ExerciseProgress, ProgressMetric } from "./exercise-progress";

/**
 * Response shapes of the exercise statistics API (kept for the mobile app), built from an ExerciseProgress in kg.
 */

export const ONE_REP_MAX_FORMULA = {
  // The formula used has always been Epley's; it was named "Lombardi" (weight × reps^0.1), which is another formula
  formula: "Epley",
  formulaDescription: "1RM = Weight × (1 + (Reps ÷ 30))",
} as const;

export const VOLUME_CALCULATION_NOTE =
  "Weekly volume = Σ weight × reps (kg) when the exercise is logged with a weight, else Σ reps, else Σ seconds (time-only exercise)";

/** Heaviest completed set per day, in kg; empty for an exercise logged without weight. */
export function toWeightProgression(progress: ExerciseProgress): WeightProgressionPoint[] {
  if (progress.metric !== "weight") return [];
  return progress.best.map((point) => ({ date: point.date, weight: point.value }));
}

/** Best estimated 1RM per day (Epley), in kg. */
export function toOneRepMax(progress: ExerciseProgress): OneRepMaxPoint[] {
  return progress.oneRepMax.map((point) => ({ date: point.date, estimatedOneRepMax: point.value }));
}

/** Weeks with at least one set, oldest first, labelled with their ISO week ("2026-W39"). */
export function toVolume(progress: ExerciseProgress): VolumePoint[] {
  return progress.weeks
    .filter((week) => week.sets > 0)
    .map((week) => ({
      week: isoWeekLabel(new Date(week.weekStart)),
      weekStart: week.weekStart,
      totalVolume: week.value,
      setCount: week.sets,
    }));
}

/** Unit of the volume values: kg × reps, reps or seconds; null when there is no data. */
export function volumeUnit(metric: ProgressMetric | null): "kg" | "reps" | "seconds" | null {
  if (metric === "weight") return "kg";
  if (metric === "reps") return "reps";
  if (metric === "time") return "seconds";
  return null;
}
