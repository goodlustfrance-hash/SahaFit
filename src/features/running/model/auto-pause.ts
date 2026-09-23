import { fromLocal, haversineM, toLocal } from "./geo";
import { DEFAULT_ENGINE_CONFIG } from "./config";

import type { RunMode } from "./types";
import type { LatLon } from "./geo";
import type { EngineConfig } from "./config";

/**
 * Automatic pause detection from GPS fixes (optionally helped by the step cadence). Pure: the service feeds every
 * fix with the current run state and writes an "auto_pause" / "auto_resume" event with `since` when a decision comes.
 *
 * Stop: during autoPauseStopConfirmMs, every fix stays within max(autoPauseStopRadiusM, its accuracy) of the centroid
 * of the window, the reported speed (when there is one) is below autoPauseStopSpeedMps and the cadence (when there is
 * one) below 60 steps/min. `since` is the first fix of that window, so the stop is dated when it really began.
 * When the device does not report speed (nor cadence), position alone cannot tell a slow walk from a stop over a few
 * seconds, so the window must be long enough for any movement faster than autoPauseStopSpeedMps to leave the radius:
 * 2 x radius / autoPauseStopSpeedMps (32 s with the default values). Missing a stop only keeps a little time active;
 * a false stop would lose distance, so the doubt goes to "still running".
 *
 * Restart (only after an automatic pause; a manual pause is never ended here): during autoPauseMoveConfirmMs, every
 * fix is further than max(autoPauseMoveDistanceM, its accuracy) from the pause centroid or reports a speed above
 * autoPauseMoveSpeedMps. `since` is the departure: the last fix still at the stop point before the moving window,
 * so that the engine counts the metres from the stop point (the first fix of the moving window is already
 * max(12 m, accuracy) away; dating the restart there lost those metres and their time at every automatic restart).
 * The stop point is where the fixes of the DEPARTURE_WINDOW_MS before the moving window come closest to the pause
 * centroid: the last fix within DEPARTURE_MARGIN_M of that closest distance. Any jitter is at most a few seconds of
 * standing counted as active time, never metres lost. Without fixes in that window, the first fix of the moving window.
 * Thresholds differ from the stop ones
 * (hysteresis) so that GPS jitter while standing does not restart the run. Two refinements against the slow drift
 * of a standing phone: the pause centroid keeps being averaged with the fixes seen while standing, and a far fix
 * whose reported speed is below autoPauseStopSpeedMps is taken as drift, not as a departure (the reported speed
 * comes from the Doppler effect, independent of the position error). Without reported speed, a drift of more than
 * autoPauseMoveDistanceM sustained for autoPauseMoveConfirmMs can still restart the run.
 *
 * No fix means no decision: losing the GPS is never taken for a stop. Fixes too inaccurate to be used
 * (accuracy > rejectAccuracyM) are ignored, and a silence longer than gapMs restarts the observation windows.
 */

export interface AutoPauseInput {
  t: number;
  lat: number;
  lon: number;
  accuracy: number | null;
  /** Reported speed, m/s; null when the device does not report one. */
  speed: number | null;
  /**
   * Current cadence, steps/min, when a step source is running (0 when it detects no steps). Leave null or undefined
   * without a step source: "no data" must not be read as "not stepping".
   */
  cadenceSpm?: number | null;
}

export type AutoPauseDecision = { action: "pause"; since: number } | { action: "resume"; since: number } | null;

export interface AutoPauseRunState {
  recording: boolean;
  pausedAutomatically: boolean;
}

export interface AutoPauseDetector {
  update(input: AutoPauseInput, state: AutoPauseRunState): AutoPauseDecision;
  reset(): void;
}

/** Below this cadence the runner is not stepping. */
export const AUTO_PAUSE_STOP_MAX_CADENCE_SPM = 60;

/**
 * Modes in which the automatic pause can run. Not on a treadmill (no position to detect a stop), and not in an
 * interval session: its time phases are measured on the active time, which an automatic pause stops, so a standing
 * recovery would never end and the next repetition would never be announced.
 */
export function autoPauseAvailable(mode: RunMode): boolean {
  return mode !== "treadmill" && mode !== "intervals";
}
/** The departure is searched among the fixes of this window before the moving window. */
const DEPARTURE_WINDOW_MS = 10_000;
/** A fix within this distance of the closest approach to the pause centroid is still at the stop point. */
const DEPARTURE_MARGIN_M = 1.5;
/** A stationary window needs at least this many fixes, whatever their rate. */
const MIN_STOP_FIXES = 3;
/** Bound on the stationary window (a few minutes of fixes), to keep each update cheap. */
const MAX_WINDOW_FIXES = 600;

interface Observation {
  t: number;
  lat: number;
  lon: number;
  accuracy: number | null;
  speed: number | null;
  cadenceSpm: number | null;
}

const finiteOrNull = (value: number | null | undefined) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null);

function toObservation(input: AutoPauseInput): Observation | null {
  const { t, lat, lon } = input;
  if (![t, lat, lon].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) return null;
  if (input.accuracy !== null && !(Number.isFinite(input.accuracy) && input.accuracy >= 0)) return null;
  return { t, lat, lon, accuracy: input.accuracy, speed: finiteOrNull(input.speed), cadenceSpm: finiteOrNull(input.cadenceSpm) };
}

/** Last fix at the stop point before `movingSince`: within DEPARTURE_MARGIN_M of the closest approach to `center`. */
function departureTime(center: LatLon, fixes: readonly Observation[], movingSince: number): number {
  const window = fixes.filter((fix) => fix.t < movingSince && fix.t >= movingSince - DEPARTURE_WINDOW_MS);
  if (window.length === 0) return movingSince;
  const distances = window.map((fix) => haversineM(center.lat, center.lon, fix.lat, fix.lon));
  const closest = Math.min(...distances);
  for (let i = window.length - 1; i >= 0; i--) if (distances[i] <= closest + DEPARTURE_MARGIN_M) return window[i].t;
  return movingSince;
}

export function createAutoPauseDetector(cfg: EngineConfig = DEFAULT_ENGINE_CONFIG): AutoPauseDetector {
  let still: Observation[] = [];
  let moving: Observation[] = [];
  /** Where the runner stopped: mean of the stationary fixes, refined during the pause. */
  let pauseCenter: LatLon | null = null;
  let pauseCenterWeight = 0;
  /** Fixes seen during the automatic pause, the last DEPARTURE_WINDOW_MS and the moving window (to date the departure). */
  let recent: Observation[] = [];
  let lastT: number | null = null;

  const stillAllowance = (fix: Observation) => Math.max(cfg.autoPauseStopRadiusM, fix.accuracy ?? 0);

  /** Centroid of the window (local plane around its first fix) and whether every fix stays within its allowance. */
  const examine = (window: readonly Observation[]) => {
    const origin = { lat: window[0].lat, lon: window[0].lon };
    const points = window.map((fix) => toLocal(origin, fix.lat, fix.lon));
    const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
    const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length;
    const fits = points.every((p, i) => Math.hypot(p.x - cx, p.y - cy) <= stillAllowance(window[i]));
    return { center: fromLocal(origin, cx, cy), fits };
  };

  /** Time the window must last: longer when nothing but the position tells that the runner stopped. */
  const requiredStillMs = (window: readonly Observation[]) => {
    if (window.every((fix) => fix.speed !== null || fix.cadenceSpm !== null)) return cfg.autoPauseStopConfirmMs;
    const radius = Math.max(...window.map(stillAllowance));
    return Math.max(cfg.autoPauseStopConfirmMs, ((2 * radius) / cfg.autoPauseStopSpeedMps) * 1000);
  };

  const whileRecording = (fix: Observation): AutoPauseDecision => {
    const slow = fix.speed === null || fix.speed < cfg.autoPauseStopSpeedMps;
    const notStepping = fix.cadenceSpm === null || fix.cadenceSpm < AUTO_PAUSE_STOP_MAX_CADENCE_SPM;
    if (!slow || !notStepping) {
      still = [];
      return null;
    }
    still.push(fix);
    if (still.length > MAX_WINDOW_FIXES) still.shift();
    // Keep the longest recent window whose fixes all stay close to their centroid
    let examined = examine(still);
    while (still.length > 1 && !examined.fits) {
      still.shift();
      examined = examine(still);
    }
    const first = still[0];
    if (still.length < MIN_STOP_FIXES || fix.t - first.t < requiredStillMs(still)) return null;

    pauseCenter = examined.center;
    pauseCenterWeight = still.length;
    recent = [fix];
    still = [];
    moving = [];
    return { action: "pause", since: first.t };
  };

  const whileAutoPaused = (fix: Observation): AutoPauseDecision => {
    // Detector created while already paused (reload): the first fix is the reference
    if (!pauseCenter) {
      pauseCenter = { lat: fix.lat, lon: fix.lon };
      pauseCenterWeight = 1;
      recent = [fix];
      return null;
    }
    recent.push(fix);
    while (recent.length > 2 && recent[0].t < fix.t - DEPARTURE_WINDOW_MS - cfg.autoPauseMoveConfirmMs) recent.shift();
    const distance = haversineM(pauseCenter.lat, pauseCenter.lon, fix.lat, fix.lon);
    // A reported speed (Doppler, independent of the position drift) near zero contradicts a displacement: jitter
    const far = distance > Math.max(cfg.autoPauseMoveDistanceM, fix.accuracy ?? 0);
    const away = far && (fix.speed === null || fix.speed >= cfg.autoPauseStopSpeedMps);
    const fast = fix.speed !== null && fix.speed > cfg.autoPauseMoveSpeedMps;
    if (!away && !fast) {
      moving = [];
      // Averaging the positions seen while standing makes the reference steadier than any single fix
      if (distance <= stillAllowance(fix)) {
        pauseCenterWeight = Math.min(pauseCenterWeight + 1, MAX_WINDOW_FIXES);
        const local = toLocal(pauseCenter, fix.lat, fix.lon);
        pauseCenter = fromLocal(pauseCenter, local.x / pauseCenterWeight, local.y / pauseCenterWeight);
      }
      return null;
    }
    moving.push(fix);
    const first = moving[0];
    if (moving.length < 2 || fix.t - first.t < cfg.autoPauseMoveConfirmMs) return null;

    const departure = departureTime(pauseCenter, recent, first.t);
    pauseCenter = null;
    pauseCenterWeight = 0;
    recent = [];
    moving = [];
    still = [];
    return { action: "resume", since: departure };
  };

  return {
    update(input, state) {
      const fix = toObservation(input);
      if (!fix || (fix.accuracy !== null && fix.accuracy > cfg.rejectAccuracyM)) return null;
      if (lastT !== null && fix.t <= lastT) return null;
      if (lastT !== null && fix.t - lastT > cfg.gapMs) {
        still = [];
        moving = [];
      }
      lastT = fix.t;

      if (state.recording) {
        moving = [];
        return whileRecording(fix);
      }
      still = [];
      if (!state.pausedAutomatically) {
        // Manual pause (or not started): only the runner ends it
        moving = [];
        pauseCenter = null;
        pauseCenterWeight = 0;
        recent = [];
        return null;
      }
      return whileAutoPaused(fix);
    },

    reset() {
      still = [];
      moving = [];
      pauseCenter = null;
      pauseCenterWeight = 0;
      recent = [];
      lastT = null;
    },
  };
}
