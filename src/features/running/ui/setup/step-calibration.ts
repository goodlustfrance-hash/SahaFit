import { calibrateStepLength, MIN_CALIBRATION_DISTANCE_M, STEP_LENGTH_MAX_M, STEP_LENGTH_MIN_M } from "../../model/stride";

import type { RunSessionHeader } from "../../model/types";

/**
 * Step length calibration offered on the setup screen. The length of ONE step (not a stride of two steps) is only
 * known from a measurement: a distance and the steps counted over it, typed by the runner or taken from a previous
 * outdoor run where both were measured over (almost) the same time. Never guessed from height or a default value.
 */

export interface StoredStepLength {
  /** Length of one step, metres. */
  stepLengthM: number;
  distanceM: number;
  steps: number;
  source: "manual" | "run";
  /** Run used for the calibration (source "run"). */
  runId: string | null;
  calibratedAt: number;
}

/** Share of the active time that the GPS and the step sensor must both cover for a run to calibrate the length. */
export const MIN_CALIBRATION_COVERAGE = 0.95;

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** Reads a stored calibration back; anything inconsistent is dropped (null) rather than used. */
export function sanitizeStoredStepLength(raw: unknown): StoredStepLength | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Partial<Record<keyof StoredStepLength, unknown>>;
  if (!finite(value.stepLengthM) || value.stepLengthM < STEP_LENGTH_MIN_M || value.stepLengthM > STEP_LENGTH_MAX_M) return null;
  if (!finite(value.distanceM) || !finite(value.steps) || !finite(value.calibratedAt)) return null;
  return {
    stepLengthM: value.stepLengthM,
    distanceM: value.distanceM,
    steps: value.steps,
    source: value.source === "run" ? "run" : "manual",
    runId: typeof value.runId === "string" ? value.runId : null,
    calibratedAt: value.calibratedAt,
  };
}

/** Calibration from a typed distance and step count; null when the values cannot give a trustworthy length. */
export function manualCalibration(distanceM: number, steps: number, now: number): StoredStepLength | null {
  const stepLengthM = calibrateStepLength(distanceM, steps);
  if (stepLengthM === null) return null;
  return { stepLengthM, distanceM, steps, source: "manual", runId: null, calibratedAt: now };
}

export interface CalibrationCandidate {
  runId: string;
  startedAt: number;
  distanceM: number;
  steps: number;
  stepLengthM: number;
}

/**
 * The most recent finished run that can calibrate the step length: GPS distance, steps from the motion sensor, and
 * both covering at least MIN_CALIBRATION_COVERAGE of the active time without any gap (otherwise the distance and the
 * steps would not describe the same stretch).
 */
export function pickCalibrationRun(headers: readonly RunSessionHeader[]): CalibrationCandidate | null {
  let best: CalibrationCandidate | null = null;
  for (const header of headers) {
    const summary = header.summary;
    if (header.status !== "finished" || !summary || header.config.mode === "treadmill") continue;
    const { steps, quality } = summary;
    if (summary.distanceSource !== "gps" || summary.distanceM < MIN_CALIBRATION_DISTANCE_M) continue;
    if (steps.source !== "motion" && steps.source !== "native") continue;
    if (steps.count === null || !(steps.count > 0)) continue;
    if (!(steps.coverage >= MIN_CALIBRATION_COVERAGE) || !(quality.coverage >= MIN_CALIBRATION_COVERAGE) || quality.gapCount > 0) continue;
    const stepLengthM = calibrateStepLength(summary.distanceM, steps.count);
    if (stepLengthM === null) continue;
    const startedAt = summary.startedAt ?? header.createdAt;
    if (!best || startedAt > best.startedAt) {
      best = { runId: header.id, startedAt, distanceM: summary.distanceM, steps: steps.count, stepLengthM };
    }
  }
  return best;
}

export function calibrationFromRun(candidate: CalibrationCandidate, now: number): StoredStepLength {
  return {
    stepLengthM: candidate.stepLengthM,
    distanceM: candidate.distanceM,
    steps: candidate.steps,
    source: "run",
    runId: candidate.runId,
    calibratedAt: now,
  };
}
