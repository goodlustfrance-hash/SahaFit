/**
 * Running module: shared vocabulary.
 *
 * Internal units are always metres, milliseconds and kilograms. Timestamps are milliseconds since the Unix epoch.
 * Conversions (km, min/km, km/h) happen only for display, in format.ts.
 *
 * A run is stored as an append-only log of records (events, GPS fixes, step samples) numbered by one shared `seq`.
 * Every metric is derived by folding that log in `seq` order (track-engine.ts), live and after a restart alike, so
 * the numbers shown during the run, after a recovery and on the summary are computed by the same code.
 */

/** Bumped whenever a change in the engine can change the numbers computed from the same records. */
// run-engine-3: final corner-aware odometer and stop detection of the engine review (run-engine-2 was an interim state)
// run-engine-4: a native step counter covers the time between its samples, screen locked included (engine/steps.ts);
// the motion estimate, the only source of the runs recorded before, gives the same numbers as with run-engine-3
// run-engine-5: native steps carried across an automatic pause whose stretch was not closed, the paused time left out
// of their coverage (engine/steps.ts); the motion estimate gives the same numbers as with run-engine-3
export const RUN_ALGORITHM_VERSION = "run-engine-5";

export type RunMode = "free" | "distance_goal" | "duration_goal" | "intervals" | "treadmill";

/** Session lifecycle. Deliberately separate from GPS quality (GpsSignal) and sync state (SyncState). */
export type RunStatus = "preparing" | "acquiring" | "recording" | "paused" | "finishing" | "finished";

export type PauseKind = "manual" | "auto";

/**
 * GPS indicator shown to the runner, computed from accuracy, freshness and consistency of the fixes.
 * "stale" only means that the last fix is old: it is not, by itself, a loss of signal.
 */
export type GpsSignal =
  | "idle" // not listening
  | "searching" // listening, no usable fix yet
  | "good" // accuracy <= goodAccuracyM
  | "fair" // usable, accuracy between goodAccuracyM and weakAccuracyM
  | "weak" // accuracy worse than weakAccuracyM
  | "stale" // last fix older than signalStaleMs
  | "unavailable" // the device reports that no position can be obtained
  | "denied" // permission refused
  | "unsupported"; // no geolocation API or not a secure context

/** Where a run is on the way to the server. "local" = saved on this device only (guest, or never queued). */
export type SyncState = "local" | "pending" | "synced" | "error" | "auth_required";

// ---------------------------------------------------------------------------------------------------------------
// Records (what is persisted)
// ---------------------------------------------------------------------------------------------------------------

/** A position as delivered by the LocationProvider, before any validation. Optional values stay null, never 0. */
export interface RawFix {
  /** Position time reported by the device (ms since epoch). */
  timestamp: number;
  /** Date.now() when the app received the position. */
  receivedAt: number;
  lat: number;
  lon: number;
  /** Radius of 68 % confidence in metres, null when not reported. */
  accuracy: number | null;
  altitude: number | null;
  altitudeAccuracy: number | null;
  /** Speed reported by the device in m/s. 0 is a valid value; null means "not reported". */
  speed: number | null;
  heading: number | null;
}

export type RunEventType =
  | "start"
  | "pause" // manual pause
  | "resume" // manual resume
  | "auto_pause"
  | "auto_resume"
  | "lap" // manual lap
  | "hidden" // the page went to the background in a browser (informational: GPS may stop)
  | "visible"
  | "restore" // the run was reopened after the app was closed, reloaded or killed
  | "phase" // interval phase change (informational)
  | "goal_reached" // informational
  | "finish";

export interface RunEventData {
  /** restore: time of the last record written before the interruption */
  lastSeenAt?: number;
  /** finish: the run was ended from the recovery screen with the data available */
  recovered?: boolean;
  /** phase: index in the expanded interval plan */
  phaseIndex?: number;
  /** auto_pause / auto_resume: when the stop or the restart really began (the event is written after confirmation) */
  since?: number;
}

export interface RunEventRecord {
  kind: "event";
  seq: number;
  type: RunEventType;
  /** Date.now() when the event happened (or `data.since` for automatic pauses, see RunEventData). */
  at: number;
  data?: RunEventData;
}

export interface RunFixRecord extends RawFix {
  kind: "fix";
  seq: number;
}

/** Cumulative step counter reported by the StepProvider since it was started for this session. */
export interface RunStepRecord {
  kind: "steps";
  seq: number;
  at: number;
  /** Total steps counted by the provider since its own start. Never decreases, except when the provider restarts. */
  total: number;
  source: StepSource;
  /** True on the first sample after the provider (re)started: its total is a new baseline, not steps. */
  baseline?: boolean;
}

export type RunRecord = RunEventRecord | RunFixRecord | RunStepRecord;

// ---------------------------------------------------------------------------------------------------------------
// Configuration chosen before the run (stored with the session, never recomputed from the profile afterwards)
// ---------------------------------------------------------------------------------------------------------------

export type RunGoal = { type: "distance"; meters: number } | { type: "duration"; ms: number };

export type IntervalTarget = { type: "time"; ms: number } | { type: "distance"; meters: number };

export interface IntervalPlan {
  warmup: IntervalTarget | null;
  work: IntervalTarget;
  recovery: IntervalTarget;
  repeats: number;
  cooldown: IntervalTarget | null;
}

export interface RunSettings {
  autoPause: boolean;
  /** Automatic lap every N metres, null = manual laps only. Default 1000. */
  autoLapMeters: number | null;
  voice: boolean;
  vibrate: boolean;
  keepScreenOn: boolean;
  countSteps: boolean;
}

export interface RunConfig {
  mode: RunMode;
  goal: RunGoal | null;
  intervals: IntervalPlan | null;
  settings: RunSettings;
  /** Weight used for calories, copied at start. null = no calorie estimate. */
  weightKg: number | null;
  weightSource: "profile" | null;
  /** Average length of ONE step (not a stride of two steps), from a calibration. null = unknown. */
  stepLengthM: number | null;
  stepLengthSource: "calibration" | null;
}

// ---------------------------------------------------------------------------------------------------------------
// Derived data (never persisted as the source of truth; recomputed from the records)
// ---------------------------------------------------------------------------------------------------------------

/** Validation result for one fix. */
export type FixStatus =
  | "accepted"
  | "candidate" // held while checking a possible relocation after a jump
  | "paused" // valid, received while the run was paused or before the start
  | "invalid" // not a finite coordinate, out of range, (0,0), negative accuracy...
  | "duplicate" // same timestamp as the previous fix
  | "out_of_order" // older than the last processed fix
  | "stale" // cached position: much older than its reception time, or older than the start
  | "inaccurate" // accuracy worse than rejectAccuracyM
  | "jump"; // incompatible with the previous accepted position (speed), and not confirmed as a relocation

/** A point of the recorded trace (accepted fixes only), with the smoothed position used for distance. */
export interface TrackPoint {
  seq: number;
  /** Engine time of the fix: device timestamp normalized (device clock offset) and set-backs of the clock corrected. */
  t: number;
  /** Raw observed coordinates (what the GPS said). */
  lat: number;
  lon: number;
  /** Smoothed coordinates (used for distance and for drawing). */
  sLat: number;
  sLon: number;
  accuracy: number | null;
  altitude: number | null;
  segment: number;
  /**
   * Cumulative counted distance of the whole run at this point (metres). Provisional for the points of the chord not
   * committed yet (counted distance plus the progress since), final once committed.
   */
  distanceM: number;
  /** Cumulative active (non paused) time of the run at this point (ms), never beyond the active time of the run. */
  activeMs: number;
}

export type SegmentEndReason = "pause" | "gap" | "relocation" | "restore" | "finish" | "open";

export interface SegmentSummary {
  index: number;
  startT: number;
  endT: number;
  distanceM: number;
  pointCount: number;
  endReason: SegmentEndReason;
}

/** A period of the run without usable observations. Never counted as distance. */
export interface GapSummary {
  from: number;
  to: number;
  reason: "signal_lost" | "app_interrupted" | "relocation";
  /** Straight line between the last point before and the first point after, for information only. */
  straightLineM: number | null;
}

export interface Lap {
  index: number;
  kind: "auto" | "manual" | "final";
  startActiveMs: number;
  endActiveMs: number;
  durationMs: number;
  distanceM: number;
  paceSecPerKm: number | null;
  /** False when the lap contains a gap (unobserved time) or ends because the run ended. */
  complete: boolean;
}

export type QualityFlag =
  | "partial" // at least one gap or interrupted period
  | "low_accuracy" // median accuracy worse than weakAccuracyM
  | "few_points" // too few accepted fixes for the duration
  | "no_gps" // treadmill or GPS never usable
  | "manual_distance"
  | "recovered" // ended or resumed from the recovery screen
  | "clock_adjusted" // the device clock went backwards during the run
  | "background_interrupted"; // the app went to the background during recording

export interface QualityReport {
  acceptedFixes: number;
  rejected: Partial<Record<FixStatus, number>>;
  medianAccuracyM: number | null;
  gapCount: number;
  unobservedMs: number;
  /** observedMs / activeMs, between 0 and 1 (1 when activeMs is 0). */
  coverage: number;
  clockAdjustments: number;
  hiddenCount: number;
  flags: QualityFlag[];
}

export type StepSource = "native" | "motion" | "distance_estimate" | "none";

export interface StepSummary {
  source: StepSource;
  /** "measured" for native, "estimated" for motion and distance based values. */
  status: "measured" | "estimated" | "unavailable";
  count: number | null;
  /** Average steps per minute over the time covered by the source. */
  cadenceSpm: number | null;
  /** Share of the active time covered by step samples (0..1). */
  coverage: number;
}

export interface CalorieEstimate {
  /** "partial": some active time had no usable speed data and was not counted. */
  status: "estimated" | "partial" | "unavailable";
  activeKcal: number | null;
  reason: "no_weight" | "no_speed_data" | null;
  weightKg: number | null;
  model: string;
}

export interface ElevationSummary {
  status: "estimated" | "unavailable";
  gainM: number | null;
  lossM: number | null;
}

/** Everything the UI, the history and the server need about a run. */
export interface RunSummary {
  algorithmVersion: string;
  status: RunStatus;
  pauseKind: PauseKind | null;
  startedAt: number | null;
  endedAt: number | null;
  /** Wall-clock time from start to finish (or to `now` while running). */
  elapsedMs: number;
  /** elapsedMs minus manual and automatic pauses. */
  activeMs: number;
  pausedMs: number;
  /** Active time covered by GPS observations (sum of segment durations). */
  observedMs: number;
  /** Active time in which the runner was moving, when it can be computed. */
  movingMs: number | null;
  unobservedMs: number;
  /** Counted distance: the official value (history, records, sync). */
  distanceM: number;
  /**
   * Live distance: distanceM plus the distance run since the last committed chord (GPS drift excluded). A chord is
   * committed only once its shape is known (up to a few tens of metres behind the runner), so during the run this is
   * the value for the goal and interval progress and the live display; it equals distanceM once the run is finished
   * or paused. Optional: absent from summaries computed before run-engine-2.
   */
  liveDistanceM?: number;
  distanceSource: "gps" | "manual" | "steps_estimate" | "none";
  /**
   * Distance / the time that produced exactly that distance (observedMs for GPS, activeMs for manual). During the run
   * the GPS average uses liveDistanceM, which covers the observed time up to the last fix.
   */
  avgSpeedMps: number | null;
  avgPaceSecPerKm: number | null;
  /** Over the last currentPaceWindowMs of the current segment; null when data is insufficient. */
  currentPaceSecPerKm: number | null;
  laps: Lap[];
  segments: SegmentSummary[];
  gaps: GapSummary[];
  quality: QualityReport;
  calories: CalorieEstimate;
  steps: StepSummary;
  elevation: ElevationSummary;
}

// ---------------------------------------------------------------------------------------------------------------
// Local session header (IndexedDB) and sync payload
// ---------------------------------------------------------------------------------------------------------------

export interface RunSessionHeader {
  /** Client generated UUID v4: the idempotency key on the server. */
  id: string;
  /** BetterAuth user id, or null for a guest run (never synced until attached to an account). */
  ownerId: string | null;
  status: RunStatus;
  config: RunConfig;
  createdAt: number;
  updatedAt: number;
  /** Last summary computed by the engine, cached for lists. */
  summary: RunSummary | null;
  /** Manual distance entered after a treadmill run (metres). */
  manualDistanceM: number | null;
  title: string | null;
  note: string | null;
  /** 1 (very hard) to 5 (very easy), optional. */
  feeling: number | null;
  /** Incremented on every change that must reach the server. */
  revision: number;
  /** Last revision acknowledged by the server. */
  syncedRevision: number;
  syncState: SyncState;
  syncError: string | null;
  /** Next seq to assign to a record. */
  nextSeq: number;
  /** Time of the last record written (used to detect interruptions). */
  lastRecordAt: number;
}
