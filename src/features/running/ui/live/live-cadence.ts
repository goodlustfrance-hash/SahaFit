import type { RunTrackerPhase, StepsState } from "../../service/run-tracker";
import type { StepSummary } from "../../model/types";

/**
 * What the live cadence tile shows. One definition per run, never a silent switch:
 * - "current": the phone's motion sensor gives a cadence of the last steps. When it has none (stopped, pause, no
 *   regular rhythm yet) the tile shows "—" with the reason, never the run average in its place; the average of the
 *   sensor steps is shown next to it, labelled as such.
 * - "average_estimate": no sensor, the steps are estimated from the GPS distance and the calibrated step length. Only
 *   an average exists, and it is an estimate derived from the speed: labelled "average" and "estimated".
 * - "none": no step data at all.
 */

export type CadenceKind = "current" | "average_estimate" | "none";
export type CadenceReason = "paused" | "no_rhythm" | "not_enough" | "no_data";

export interface LiveCadenceView {
  kind: CadenceKind;
  /** Steps per minute shown as the value of the tile (null: "—"). */
  valueSpm: number | null;
  /** Run average of the sensor steps, shown as a labelled note next to the current cadence. */
  averageSpm: number | null;
  /** Why the value is "—". */
  reason: CadenceReason | null;
}

export interface LiveCadenceInput {
  phase: RunTrackerPhase;
  stepsState: StepsState;
  /** Cadence of the last steps from the step provider (snapshot.cadenceSpm). */
  currentSpm: number | null;
  steps: Pick<StepSummary, "source" | "cadenceSpm">;
}

const showable = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

export function liveCadenceView({ phase, stepsState, currentSpm, steps }: LiveCadenceInput): LiveCadenceView {
  const sensorSteps = steps.source === "motion" || steps.source === "native";
  if (sensorSteps || stepsState === "active") {
    const valueSpm = showable(currentSpm) ? currentSpm : null;
    const averageSpm = sensorSteps && showable(steps.cadenceSpm) ? steps.cadenceSpm : null;
    const reason: CadenceReason | null = valueSpm !== null ? null : phase === "paused" ? "paused" : "no_rhythm";
    return { kind: "current", valueSpm, averageSpm, reason };
  }
  if (steps.source === "distance_estimate") {
    const valueSpm = showable(steps.cadenceSpm) ? steps.cadenceSpm : null;
    return { kind: "average_estimate", valueSpm, averageSpm: null, reason: valueSpm === null ? "not_enough" : null };
  }
  return { kind: "none", valueSpm: null, averageSpm: null, reason: "no_data" };
}
