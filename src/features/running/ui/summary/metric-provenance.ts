/**
 * Where each number of a run summary comes from, so the summary never presents an estimate as a measure.
 *
 * - measured: observed directly (GPS positions, event timestamps, a hardware step counter)
 * - estimated: computed from a model (calories, steps from phone movements or from the distance, elevation...)
 * - partial: part of the active time was not observed and is not counted (a reopening of the app during a pause
 *   misses nothing: it is listed in the interruptions, the distance stays measured)
 * - manual: entered by hand (treadmill distance) or computed from such a value
 * - unavailable: no value ("—"), always with a reason
 *
 * Pure: the UI turns the reason codes into short sentences.
 */
import { knownMovingMs } from "../../model/export";

import type { RunMode, RunSummary } from "../../model/types";

export type ProvenanceKind = "measured" | "estimated" | "partial" | "manual" | "unavailable";

export type ProvenanceReason =
  | "gps_gaps"
  | "no_gps_position"
  | "treadmill_enter_distance"
  | "treadmill_no_gps"
  | "distance_from_steps"
  | "manual_distance"
  | "too_short"
  | "pace_observed"
  | "pace_manual"
  | "pace_steps"
  | "moving_gps"
  | "calories_model"
  | "calories_unobserved"
  | "no_weight"
  | "no_speed_data"
  | "steps_native"
  | "steps_motion"
  | "steps_distance"
  | "steps_coverage"
  | "steps_none"
  | "cadence_short"
  | "elevation_gps"
  | "elevation_insufficient";

export interface MetricProvenance {
  kind: ProvenanceKind;
  reason: ProvenanceReason | null;
}

export interface SummaryProvenance {
  distance: MetricProvenance;
  pace: MetricProvenance;
  activeTime: MetricProvenance;
  elapsedTime: MetricProvenance;
  movingTime: MetricProvenance;
  calories: MetricProvenance;
  steps: MetricProvenance;
  cadence: MetricProvenance;
  elevation: MetricProvenance;
}

/** Below this share of the active time covered by step samples, the step count is partial (same rule as calories). */
export const FULL_COVERAGE_RATIO = 0.9;

const provenance = (kind: ProvenanceKind, reason: ProvenanceReason | null = null): MetricProvenance => ({ kind, reason });

const isPositive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const isNonNegative = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

function distanceProvenance(summary: RunSummary, mode: RunMode): MetricProvenance {
  switch (summary.distanceSource) {
    case "gps":
      if (summary.quality.acceptedFixes === 0) return provenance("unavailable", "no_gps_position");
      // Same criterion as the calories and the laps: only active time that went unobserved makes it partial
      return isPositive(summary.unobservedMs) ? provenance("partial", "gps_gaps") : provenance("measured");
    case "manual":
      return provenance("manual", "manual_distance");
    case "steps_estimate":
      return provenance("estimated", "distance_from_steps");
    case "none":
    default:
      return provenance("unavailable", mode === "treadmill" ? "treadmill_enter_distance" : "no_gps_position");
  }
}

function paceProvenance(summary: RunSummary, distance: MetricProvenance): MetricProvenance {
  if (distance.kind === "unavailable") return distance;
  if (!isPositive(summary.avgPaceSecPerKm)) return provenance("unavailable", "too_short");
  if (summary.distanceSource === "manual") return provenance("manual", "pace_manual");
  if (summary.distanceSource === "steps_estimate") return provenance("estimated", "pace_steps");
  // Distance and time cover exactly the same observed intervals: consistent even when there were gaps
  return provenance("measured", "pace_observed");
}

function caloriesProvenance(summary: RunSummary, mode: RunMode): MetricProvenance {
  const { calories } = summary;
  if (calories.status === "unavailable" || !isNonNegative(calories.activeKcal)) {
    if (calories.reason === "no_weight") return provenance("unavailable", "no_weight");
    // On a treadmill the speed comes from the distance typed afterwards
    return provenance("unavailable", mode === "treadmill" && summary.distanceSource === "none" ? "treadmill_enter_distance" : "no_speed_data");
  }
  return calories.status === "partial" ? provenance("partial", "calories_unobserved") : provenance("estimated", "calories_model");
}

function stepsProvenance(summary: RunSummary): MetricProvenance {
  const { steps } = summary;
  if (steps.status === "unavailable" || !isNonNegative(steps.count)) return provenance("unavailable", "steps_none");
  if (steps.source === "distance_estimate") return provenance("estimated", "steps_distance");
  if (steps.source === "native" || steps.source === "motion") {
    if (!(steps.coverage >= FULL_COVERAGE_RATIO)) return provenance("partial", "steps_coverage");
    return steps.source === "native" ? provenance("measured", "steps_native") : provenance("estimated", "steps_motion");
  }
  return provenance("unavailable", "steps_none");
}

function cadenceProvenance(summary: RunSummary, steps: MetricProvenance): MetricProvenance {
  if (steps.kind === "unavailable") return steps;
  if (!isPositive(summary.steps.cadenceSpm)) return provenance("unavailable", "cadence_short");
  // An average over the covered minutes only: valid even when the coverage is partial
  if (summary.steps.source === "native") return provenance("measured", "steps_native");
  return provenance("estimated", summary.steps.source === "distance_estimate" ? "steps_distance" : "steps_motion");
}

export function summaryProvenance(summary: RunSummary, mode: RunMode): SummaryProvenance {
  const treadmill = mode === "treadmill";
  const distance = distanceProvenance(summary, mode);
  const steps = stepsProvenance(summary);
  const elevationAvailable = summary.elevation.status === "estimated" && isNonNegative(summary.elevation.gainM);
  return {
    distance,
    pace: paceProvenance(summary, distance),
    activeTime: provenance("measured"),
    elapsedTime: provenance("measured"),
    // No usable GPS position at all: the moving time was never observed ("—", not "0:00")
    movingTime:
      knownMovingMs(summary) !== null
        ? provenance("estimated", "moving_gps")
        : provenance("unavailable", treadmill ? "treadmill_no_gps" : "no_gps_position"),
    calories: caloriesProvenance(summary, mode),
    steps,
    cadence: cadenceProvenance(summary, steps),
    elevation: elevationAvailable
      ? provenance("estimated", "elevation_gps")
      : provenance("unavailable", treadmill ? "treadmill_no_gps" : "elevation_insufficient"),
  };
}
