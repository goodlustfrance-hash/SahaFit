/**
 * Step length calibration.
 *
 * Vocabulary (easy to mix up): a STEP goes from one foot contact to the next contact of the other foot; a STRIDE is
 * two steps (back to the same foot). Step counters count steps, so everything here, and RunConfig.stepLengthM, is a
 * step length. A stride length is twice the step length.
 *
 * The length is only known from a calibration (a counted distance and the steps measured over it). It is never
 * guessed from height, sex or a default value.
 */

/** Plausible step lengths, from a slow shuffle to an elite sprint. Outside of it the calibration is wrong. */
export const STEP_LENGTH_MIN_M = 0.3;
export const STEP_LENGTH_MAX_M = 2.5;
/** Below this distance the GPS error (a few metres) would dominate the calibration. */
export const MIN_CALIBRATION_DISTANCE_M = 100;

const isValidStepLength = (stepLengthM: number) =>
  Number.isFinite(stepLengthM) && stepLengthM >= STEP_LENGTH_MIN_M && stepLengthM <= STEP_LENGTH_MAX_M;

/** Length of one step (metres) from a calibration, or null when the inputs cannot give a trustworthy value. */
export function calibrateStepLength(distanceM: number, steps: number): number | null {
  if (!Number.isFinite(distanceM) || distanceM < MIN_CALIBRATION_DISTANCE_M) return null;
  if (!Number.isFinite(steps) || steps <= 0) return null;
  const stepLengthM = distanceM / steps;
  return isValidStepLength(stepLengthM) ? stepLengthM : null;
}

/** Whole number of steps over a distance with a calibrated step length; null without a valid length. */
export function stepsFromDistance(distanceM: number, stepLengthM: number | null): number | null {
  if (stepLengthM === null || !isValidStepLength(stepLengthM)) return null;
  if (!Number.isFinite(distanceM) || distanceM < 0) return null;
  return Math.round(distanceM / stepLengthM);
}

/** Distance covered by a number of steps with a calibrated step length; null without a valid length. */
export function distanceFromSteps(steps: number, stepLengthM: number | null): number | null {
  if (stepLengthM === null || !isValidStepLength(stepLengthM)) return null;
  if (!Number.isFinite(steps) || steps < 0) return null;
  return steps * stepLengthM;
}

/** Stride (two steps) from a step length. */
export function strideFromStepLength(stepLengthM: number): number {
  return stepLengthM * 2;
}

/** Step length from a stride (two steps), for a value entered as a stride. */
export function stepLengthFromStride(strideM: number): number {
  return strideM / 2;
}
