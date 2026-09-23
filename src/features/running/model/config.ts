import type { RunSettings } from "./types";

/**
 * Tunable thresholds of the running engine. They are design parameters to validate on real runs,
 * not accuracy guarantees. Every value is in metres, milliseconds or m/s.
 */
export interface EngineConfig {
  // --- GPS indicator ----------------------------------------------------------------------------------------
  /** Accuracy at or below this value shows a "good" signal. */
  goodAccuracyM: number;
  /** Accuracy above this value shows a "weak" signal (warning). */
  weakAccuracyM: number;
  /** Without a new fix for this long the indicator shows "stale" (not a loss by itself). */
  signalStaleMs: number;

  // --- Acquisition (before the start) --------------------------------------------------------------------------
  /** Consecutive fixes at or below acquisitionAccuracyM needed to call the position stabilised. */
  acquisitionFixes: number;
  acquisitionAccuracyM: number;

  // --- Validation of each fix ----------------------------------------------------------------------------------
  /** Fixes whose accuracy is worse than this never add distance. */
  rejectAccuracyM: number;
  /** A fix received more than this after its own timestamp is a cached position. */
  staleFixMs: number;
  /** A device timestamp further than this in the future of its reception time is replaced by the reception time. */
  futureToleranceMs: number;
  /**
   * Speed above which a displacement is a jump. 12 m/s (43 km/h) is above an elite sprint,
   * so that no legitimate sprint is ever rejected.
   */
  maxSpeedMps: number;
  /** Consistent fixes needed after a jump to accept the new place (relocation) and open a new segment. */
  relocationFixes: number;

  // --- Segments --------------------------------------------------------------------------------------------------
  /** Silence longer than this between two accepted fixes opens a new segment; nothing is counted across it. */
  gapMs: number;

  // --- Smoothing and distance -------------------------------------------------------------------------------
  /** Process noise of the constant-velocity Kalman filter, as an acceleration (m/s²). */
  kalmanAccelerationNoise: number;
  /** Accuracy used when a fix does not report one. */
  defaultAccuracyM: number;
  /**
   * Smallest displacement ever counted (m): the drift guard of the pending progress and the residual committed when a
   * segment closes. The chord thresholds themselves (split tolerance, minimum chord, stop radius) are in
   * engine/odometer.ts since run-engine-2.
   */
  anchorMinM: number;
  /** @deprecated Unused since run-engine-2 (fixed 4 × accuracy chords, capped at 30 m); kept for existing configs. */
  anchorMaxM: number;
  /** @deprecated Unused since run-engine-2; kept for existing configs. */
  anchorAccuracyFactor: number;

  // --- Pace ----------------------------------------------------------------------------------------------------
  currentPaceWindowMs: number;
  /** Below this distance or duration in the window, the current pace is "—". */
  currentPaceMinDistanceM: number;
  currentPaceMinMs: number;
  /** Slower than this (walking very slowly or standing), the current pace is "—" instead of a huge number. */
  maxDisplayedPaceSecPerKm: number;

  // --- Moving time ---------------------------------------------------------------------------------------------
  movingSpeedMps: number;

  // --- Automatic pause (hysteresis: different rules to stop and to restart) ---------------------------------
  autoPauseStopSpeedMps: number;
  autoPauseStopRadiusM: number;
  autoPauseStopConfirmMs: number;
  autoPauseMoveSpeedMps: number;
  autoPauseMoveDistanceM: number;
  autoPauseMoveConfirmMs: number;

  // --- Elevation -----------------------------------------------------------------------------------------------
  /** Altitudes with a worse (or unknown) vertical accuracy are ignored; below enough of them, elevation is unavailable. */
  maxAltitudeAccuracyM: number;
  /** Altitude changes smaller than this are treated as noise (hysteresis). */
  elevationThresholdM: number;
}

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  goodAccuracyM: 20,
  weakAccuracyM: 50,
  signalStaleMs: 10_000,

  acquisitionFixes: 3,
  acquisitionAccuracyM: 30,

  rejectAccuracyM: 75,
  staleFixMs: 30_000,
  futureToleranceMs: 5_000,
  maxSpeedMps: 12,
  relocationFixes: 3,

  gapMs: 12_000,

  kalmanAccelerationNoise: 1.5,
  defaultAccuracyM: 30,
  // run-engine-1 committed fixed chords of anchorAccuracyFactor × accuracy (capped at anchorMaxM): 3 m chords counted
  // the GPS noise (+9 to +14 %), 20 to 30 m chords cut every corner (-4.5 % on a city grid, -47 % on switchbacks).
  // run-engine-2 follows the shape of the track instead (engine/odometer.ts); only anchorMinM is still used.
  anchorMinM: 3,
  anchorMaxM: 30,
  anchorAccuracyFactor: 4,

  currentPaceWindowMs: 30_000,
  currentPaceMinDistanceM: 25,
  currentPaceMinMs: 10_000,
  maxDisplayedPaceSecPerKm: 30 * 60,

  movingSpeedMps: 0.5,

  autoPauseStopSpeedMps: 0.5,
  autoPauseStopRadiusM: 8,
  autoPauseStopConfirmMs: 6_000,
  autoPauseMoveSpeedMps: 1.2,
  autoPauseMoveDistanceM: 12,
  autoPauseMoveConfirmMs: 3_000,

  maxAltitudeAccuracyM: 15,
  elevationThresholdM: 3,
};

export const DEFAULT_RUN_SETTINGS: RunSettings = {
  autoPause: false,
  autoLapMeters: 1000,
  voice: true,
  vibrate: true,
  keepScreenOn: true,
  countSteps: true,
};

/** Observations are written to IndexedDB at least this often while recording (events are written immediately). */
export const RECORD_FLUSH_MS = 5_000;
/** ...or as soon as this many records are waiting. */
export const RECORD_FLUSH_MAX = 20;
/** Step samples are recorded at this interval while recording, plus right before a pause and after a resume. */
export const STEP_SAMPLE_MS = 5_000;
/** The UI is refreshed at most this often (battery). */
export const UI_REFRESH_MS = 1_000;

/** Standard distances for personal records (metres). */
export const RECORD_DISTANCES_M = [1_000, 5_000, 10_000, 21_097.5, 42_195] as const;
