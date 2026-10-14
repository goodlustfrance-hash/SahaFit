import { runConfigSchema } from "../sync/run-sync.schema";
import { orderRecords } from "../sync/build-sync-payload";
import { createRunEngine } from "../model/track-engine";
import { liveDistanceOf } from "../model/live-distance";
import { announcementsToMake, expandPlan, intervalProgress } from "../model/intervals";
import { goalMilestones, goalProgress } from "../model/goals";
import { createClockOffsetEstimator } from "../model/engine/fix-input";
import { DEFAULT_ENGINE_CONFIG, RECORD_FLUSH_MAX, RECORD_FLUSH_MS, STEP_SAMPLE_MS, UI_REFRESH_MS } from "../model/config";
import { autoPauseAvailable, createAutoPauseDetector } from "../model/auto-pause";
import { createWakeLock } from "./wake-lock";
import { STEP_DATA_TIMEOUT_MS, getStepProvider } from "./step-provider";
import { requestRunSync, queueRunUpload } from "./run-sync-service";
import { getRunRepository } from "./run-storage";
import { getRunSessionLocks, partitionUnfinished } from "./run-session-lock";
import { broadcastRunsChanged, notifyRunDataChanged } from "./run-events";
import { getLocationProvider } from "./location-provider";
import { createBrowserInterruptionNotice } from "./interruption-notice";
import { createAnnouncer } from "./announcer";

import type { RunRepository } from "../storage/run-repository";
import type {
  GpsSignal,
  Lap,
  RawFix,
  RunConfig,
  RunEventData,
  RunEventRecord,
  RunEventType,
  RunFixRecord,
  RunRecord,
  RunSessionHeader,
  RunSettings,
  RunStatus,
  RunStepRecord,
  RunSummary,
  StepSource,
  TrackPoint,
} from "../model/types";
import type { RunEngine } from "../model/track-engine";
import type { ForcedPhaseChange, IntervalPhase, IntervalProgress } from "../model/intervals";
import type { EngineConfig } from "../model/config";
import type { AutoPauseDecision, AutoPauseDetector } from "../model/auto-pause";
import type { WakeLockController, WakeLockState } from "./wake-lock";
import type { MotionPermission, StepProvider } from "./step-provider";
import type { RunSessionLock, RunSessionLocks } from "./run-session-lock";
import type { LocationError, LocationListener, LocationProvider } from "./location-provider";
import type { Announcer } from "./announcer";

/**
 * Run tracker: the orchestrator of a run in the page (module singleton, survives client-side navigation).
 *
 * Lifecycle: idle → prepare() ("acquiring" = GPS listening before the start, or "preparing" for a treadmill run,
 * nothing stored) → start() → recording ⇄ paused → finish() ("finishing" while the end is written, then "finished",
 * which stays until the next prepare()). restore() reopens an unfinished run after a reload or a crash;
 * finishRecovered() ends it with the data available; discard() deletes it.
 *
 * Rules:
 * - One run at a time and ONE location subscription: subscribing components (navigation) never start anything;
 *   prepare/start/restore while a run is recording, paused or finishing throw RunTrackerError("run_active").
 *   Across tabs, the tab recording a run holds a Web Lock on it (run-session-lock.ts), and prepare/start/restore
 *   throw RunTrackerError("run_active_elsewhere") while another tab or window of this browser holds the lock of an
 *   unfinished run of the same owner (or of a guest run): one recording per browser, one GPS watch.
 * - The GPS acquisition (prepare(), before the start) is bounded: it ends by itself (cancelPreparation) after
 *   ACQUISITION_MAX_MS without a start, and when the page stays hidden for ACQUISITION_HIDDEN_MAX_MS (checked again
 *   when the page comes back, since a hidden page may not run its timers). The position is only read around a run.
 * - The owner of a new run is the account the page resolves at start() (setRunTrackerOwner), not the one of prepare():
 *   after a sign-out or a sign-in in this page during the acquisition, the run belongs to the current account (or is a
 *   guest run), and the weight read for the previous account is not recorded in it.
 * - Records: events are written at once (awaited); fixes and step samples are buffered and written every
 *   RECORD_FLUSH_MS or RECORD_FLUSH_MAX records, and when the page is hidden (a "hidden" event, "visible" on return,
 *   in the browser only: the store app keeps its GPS in the background).
 *   The header (cached summary, status, nextSeq, lastRecordAt) is updated in the same transaction as the records.
 *   A failed write keeps the records in memory and retries (1 s, 2 s, 5 s, 10 s then every 30 s); snapshot.storage
 *   shows it. While the storage fails, the buffer size and the flush timer trigger no write (each attempt rewrites
 *   the whole buffer): only the retry schedule, events, lifecycle flushes and user actions do. The header only
 *   becomes "finished" in the transaction that stores the finish event, so the sync never sees a finished header
 *   without its finish record.
 * - Every fix goes to the live engine (the same fold as the replay) and, with settings.autoPause, to the automatic
 *   pause detector, whose decisions become auto_pause / auto_resume events with data.since. Fixes received before the
 *   start only feed the acquisition indicator and are not stored. The automatic pause never runs in an interval
 *   session: time phases are measured on the active time, which an automatic pause stops, so a standing recovery
 *   would never end (the setting is ignored in that mode, and the setup screen explains it).
 * - Goals and interval phases use the live distance of the summary (liveDistanceM): the counted distance only grows
 *   by committed chords, up to about 100 m behind the runner.
 * - Steps: the StepProvider runs from the start when settings.countSteps and the motion permission allow it. A
 *   sample is written every STEP_SAMPLE_MS while motion data flows, right before a pause and right after a resume.
 *   The first sample after the provider (re)started is a baseline: total 0 at the moment it started (the provider
 *   counts from 0 at its start, so no step is invented or lost). After a silence of the sensor (page hidden) the next
 *   sample is a new baseline, so the unobserved time is not counted as covered. An automatic restart is dated in the
 *   past (data.since, the departure from the stop): a sample dated `since` with the provider total at that moment
 *   comes right after the auto_resume event (a baseline for the motion estimate; the pedometer's is an ordinary sample,
 *   which closes a stretch the engine carried across the pause, below, and is the reference otherwise), so the steps
 *   of the departure are counted like its distance. The pedometer's total at `since` is that of its last callback
 *   before it, and only when the page stayed visible since that callback (no hide nor return after it): a hidden page's
 *   events may be held by the system, then delivered with the steps of the pause, or stop. Otherwise no such sample:
 *   the first sample after the auto_resume is the reference, as after a manual resume (the departure's steps before it
 *   are neither counted nor covered); when the engine carries the pedometer's reference across the pause (below), that
 *   first sample closes the whole stretch instead, the departure included.
 *   The phone's pedometer (source "native", store app) counts on with the screen locked and may report those steps
 *   late (Android without the app's patch: with its first event after the return; iOS: its total catches up). It has
 *   no silence rule: the steps it reports belong to the active time since its previous sample (engine/steps.ts covers
 *   that time), but an interval is only closed by a fresh total. The total is stale when the page was hidden, or came
 *   back, after the provider's last event (lastDataAt(): an event, or the end of an exact count): the hide time is
 *   kept for every location kind. While stale no sample is written but the total 0 of the provider's origin (exact),
 *   so the reference sample stays and the next fresh total closes the whole stretch. A fresh total of a hidden page
 *   is only known up to its last event, which may be the last one for long (the system may stop delivering them
 *   partway through a lock): the samples of a hidden page, and the one written at its return, are dated at that event
 *   (when it tells more than the last sample: later, or of the same millisecond with more steps), never later. A
 *   manual pause, a restore or the finish drop the reference: a stretch they end before a fresh total is not covered,
 *   and its steps are not counted (the summary says it, partial coverage). An automatic pause whose stretch no fresh
 *   total closed does not (run-engine-5): the engine carries the pedometer's reference across it (engine/steps.ts),
 *   and the next fresh total, after the restart or at the finish, closes the whole stretch, its paused time not
 *   covered, all its steps counted up to MAX_CARRIED_CADENCE_SPM (250 steps/min) over its active time: steps taken on
 *   the spot during the pause are counted with the walk up to that cadence. Beyond it, or beyond MAX_CARRIED_PAUSE_MS
 *   (10 minutes) of pause, the stretch is dropped as before. Otherwise steps counted during a pause are never counted.
 *   A hidden page gives the automatic pause no cadence (unknown, not "not stepping").
 *   The origin baseline of the pedometer is dated at the moment its count starts from (StepProvider.originAt(): iOS's
 *   measurement start, Android's first event), never moved forward: iOS's first update may come after a locked
 *   stretch and carry all its steps. A resume before its first measurement drops that origin when it lies before the
 *   pause (iOS: the first update will carry the steps of the pause), the first total is then a new reference. A
 *   pedometer that never reported is never asked for an exact count (its steps stay unavailable).
 * - Pauses and the pedometer: a manual pause runs the short catch-up of the finish (at most STEP_CATCH_UP_MS, sample
 *   and event dated at the tap) when the total may lag: Android just after an unlock, iOS always (its updates lag 2 to
 *   3 s). The run is on hold meanwhile (controls ignored, positions and page changes applied after the pause). When
 *   iOS's exact count does not come in time (or is no count), its total is only known up to its last update: the
 *   closing sample is dated there, like a hidden page's, never at the tap (the coverage stops at that update). A resume
 *   asks iOS's exact count up to its tap the same way (on hold; a fresh total is asked, Android has nothing to give):
 *   the reference of the resumed stretch is dated at the tap with that total, so the last steps of the pause, which
 *   its lagging updates had not brought yet, are never counted after it. Without an answer in time the reference is
 *   the sample of that moment. An automatic pause whose stretch was not all seen (page hidden, or back without a
 *   sample since the return) closes the steps at its `since` with iOS's exact count of that moment (catchUpTo,
 *   whatever the freshness, on hold like a manual pause; its answer is written as an ordinary sample, the replay never
 *   asks, and kept as the total of that moment for a restart). Without it, when the current total may not cover the
 *   stretch (hidden page, or stale), the last sample is the total of the last event, dated there, when that event came
 *   before `since`; else the last total known at or before `since` (the callbacks' history), dated at its own callback,
 *   never at `since`: the system may have held the events of the locked screen, and a batch delivered after `since`
 *   does not tell how many of its steps came before it. Android keeps no history: without a fresh total the stretch
 *   after its last event is not closed at the pause, the engine carries it to the next fresh total (above).
 * - Announcements (laps, goal marks, interval phases, automatic pauses) go through the formatter given by the UI.
 *   At most one utterance per refresh, and no burst after a restore: the "last announced" markers are set to the
 *   current values without speaking. start() and restore() unlock the audio synchronously (call them in the gesture).
 * - Finish: sensors stopped first (no fix after the finish event), last step sample, finish event, flush, then the
 *   upload is queued for a run of an account. A pedometer that may still owe steps (Android just after an unlock,
 *   iOS always: its exact count is asked) gets at most STEP_CATCH_UP_MS for its last total: meanwhile the GPS is off
 *   and the phase is "finishing", and the last sample and the finish event are dated at the tap (the last sample at
 *   iOS's last update when its count did not come, as for a pause). During an automatic pause the pedometer's last
 *   sample is written too, after the same catch-up and dated by the same rules: received while paused, it counts
 *   nothing by itself, the engine closes with it a stretch carried across the pause. Never for the motion estimate nor
 *   during a manual pause (nothing is sampled there, as before).
 * - Store app: its native location service outlives a reload of the web view (language selector, iOS reloading the
 *   page after a web content crash), and the new page's provider knows nothing of it. A new tracker has no run in its
 *   page, so it stops those leftover updates at once (LocationProvider.stopLeftover); finishRecovered() and discard()
 *   of a run from an earlier page stop them too. restore() starts the GPS again.
 * - Screen: with settings.keepScreenOn the wake lock is held from prepare() (a phone that sleeps during the GPS
 *   acquisition stops it) to the finish. holdScreen(true) (the black screen is locked) holds it too whatever the setting
 *   says, without changing it, until holdScreen(false) or the end of the run. A lock lost on a visible page while
 *   recording ("active" → "denied", see wake-lock.ts) is announced at once (vibration, and the voice or a beep): the
 *   screen is about to go off.
 * - Browser limits (location.kind "web", GPS run): a hidden page receives no position. When it is hidden while
 *   recording (or automatically paused), backgroundNotice.hidden() shows a system notification; when it is visible
 *   again, backgroundNotice.visible() removes it (also at start(), restore(), finishRecovered() and discard(), clicks
 *   in a visible page: a notification left by an earlier page of a discarded tab would otherwise stay in the tray
 *   about a run that is going on here, finished or deleted). If no position came for longer than gapMs,
 *   snapshot.interruption describes what was not counted, from the gap the engine records at the first position after
 *   the return (its straight line is shown, never counted), with a short spoken cue and a vibration.
 *   dismissInterruption() hides it.
 * - Ids: crypto.randomUUID(). Treadmill: no GPS at all. Nothing is logged (no coordinates, no weight).
 */

// ---------------------------------------------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------------------------------------------

export type AnnouncementEvent =
  | { kind: "lap"; lap: Lap }
  | { kind: "goal"; milestone: number }
  | { kind: "goal_reached" }
  | { kind: "phase"; phase: IntervalPhase; phaseIndex: number }
  | { kind: "intervals_done" }
  | { kind: "auto_pause" }
  | { kind: "auto_resume" }
  /** Back in a browser page after positions stopped for durationMs (page hidden): that distance is not counted. */
  | { kind: "interrupted"; durationMs: number }
  /** The screen wake lock was lost on a visible page and could not be taken back: the screen may go off. */
  | { kind: "screen_lost" };

/** Localized text of an announcement (null: vibration / beep only). Goal marks are 25, 50 and 75; 100 % is "goal_reached". */
export type AnnouncementFormatter = (event: AnnouncementEvent) => string | null;

/**
 * A browser page hidden while recording a GPS run, then visible again: no position came meanwhile. gapMs and
 * straightLineM come from the gap(s) the engine recorded at the first accepted position after the return (measured);
 * until then they are null and the duration is returnedAt − hiddenAt. The straight line is never counted.
 */
export interface LiveInterruption {
  hiddenAt: number;
  returnedAt: number;
  measured: boolean;
  gapMs: number | null;
  straightLineM: number | null;
}

export type RunTrackerPhase = "idle" | RunStatus;

export type StepsState = "off" | "needs_permission" | "active" | "denied" | "unavailable";

export interface RunTrackerSnapshot {
  phase: RunTrackerPhase;
  sessionId: string | null;
  ownerId: string | null;
  config: RunConfig | null;
  /** Live summary, refreshed at most every UI_REFRESH_MS (null before the start). */
  summary: RunSummary | null;
  signal: { signal: GpsSignal; accuracyM: number | null; lastFixAt: number | null };
  /** endsAt: when the GPS acquisition stops by itself without a start (null when no acquisition runs). */
  acquisition: { stableFixes: number; ready: boolean; endsAt: number | null };
  lastPosition: { lat: number; lon: number; accuracy: number | null } | null;
  /** Changes when track() gets new points. */
  trackVersion: number;
  /**
   * Before the start: "needs_permission" (iOS), "unavailable" (no sensor API), "off" (disabled, or waiting for the
   * start). During the run: "active" while the provider runs, "unavailable" when no motion data came (or the pedometer
   * did not start) within 3 s. `source`: "native" for the phone's pedometer (store app), "motion" for the estimate.
   */
  steps: { state: StepsState; source: StepSource };
  storage: { state: "ok" | "error" | "quota"; lastSavedAt: number | null; pendingRecords: number };
  wakeLock: WakeLockState;
  intervals: IntervalProgress | null;
  goal: { ratio: number; remaining: number; reached: boolean } | null;
  cadenceSpm: number | null;
  /** gps_denied / gps_unsupported first, then storage, then gps_unavailable. GPS errors never apply to a treadmill run. */
  error: "gps_denied" | "gps_unavailable" | "gps_unsupported" | "storage" | null;
  /** The last background interruption of a web GPS run, until the runner dismisses it (null otherwise). */
  interruption: LiveInterruption | null;
}

export interface RunTracker {
  /** The SAME object until something changed (useSyncExternalStore). */
  getSnapshot(): RunTrackerSnapshot;
  subscribe(listener: () => void): () => void;
  /**
   * GPS acquisition (not for a treadmill run); nothing is stored. Allowed again while acquiring (new config).
   * Ends by itself after ACQUISITION_MAX_MS without a start or ACQUISITION_HIDDEN_MAX_MS hidden. A GPS preparation
   * rejects with RunTrackerError("run_active_elsewhere") while another tab records a run of this owner (a treadmill
   * one is refused at start()).
   */
  prepare(config: RunConfig, ownerId: string | null): Promise<void>;
  cancelPreparation(): void;
  /**
   * Persists the header and the start event. Call it from the click handler: it unlocks the audio synchronously.
   * Call getStepProvider()?.requestPermission() in the same handler first (motion permission of iOS, pedometer of the
   * store app) and pass the answer (ui/motion-permission.ts).
   * Rejects with RunTrackerError("run_active_elsewhere") (and ends the preparation) while another tab or window of
   * this browser records a run of this owner.
   */
  start(options?: { motionPermission?: MotionPermission }): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  lap(): Promise<void>;
  /** Intervals: ends the current phase now (a distance phase without GPS never ends by itself). */
  nextPhase(): Promise<void>;
  /** Returns the session id; stops every sensor. Rejects with RunTrackerError("storage") if the end could not be written yet (retried). */
  finish(): Promise<string>;
  /**
   * Reopens an unfinished run: replays its records and writes a "restore" event (the interruption becomes a gap).
   * Call it from the click handler: it unlocks the audio synchronously, like start().
   */
  restore(sessionId: string, options?: { motionPermission?: MotionPermission }): Promise<void>;
  /** Ends an unfinished run at its last record, with data.recovered. A run with nothing recorded is deleted. */
  finishRecovered(sessionId: string): Promise<void>;
  /** Deletes an unfinished run (the UI confirms first). */
  discard(sessionId: string): Promise<void>;
  track(): readonly TrackPoint[];
  /** voice / vibrate / keepScreenOn / autoPause during a run; every setting before the start. */
  updateSettings(patch: Partial<RunSettings>): void;
  setAnnouncementFormatter(formatter: AnnouncementFormatter | null): void;
  /** Hides snapshot.interruption (the banner was closed). */
  dismissInterruption(): void;
  /**
   * The black running screen is locked (true) or unlocked (false): while it is locked, the screen wake lock is held
   * whatever settings.keepScreenOn says (a browser's GPS stops with the screen), and the setting is left as it is.
   * Call it in the gesture that locks it: a request made in a gesture has the best chance. Ignored without an open run.
   */
  holdScreen(on: boolean): void;
  /** Writes the buffered records now (the tracker also does it on its own). Resolves false when the write failed. */
  flush(): Promise<boolean>;
}

export type RunTrackerErrorCode =
  | "run_active"
  | "not_prepared"
  | "busy"
  | "invalid_config"
  | "not_found"
  | "already_finished"
  | "not_started"
  | "run_active_elsewhere"
  | "storage";

export class RunTrackerError extends Error {
  readonly code: RunTrackerErrorCode;

  constructor(code: RunTrackerErrorCode, message?: string, options?: { cause?: unknown }) {
    super(message ?? code, options);
    this.name = "RunTrackerError";
    this.code = code;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Dependencies (injected; the browser ones are wired in getRunTracker)
// ---------------------------------------------------------------------------------------------------------------

export interface TrackerClock {
  now(): number;
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export type LifecycleEvent = "hidden" | "visible" | "pagehide";

export interface TrackerLifecycle {
  subscribe(listener: (event: LifecycleEvent) => void): () => void;
}

/** Web GPS runs: the system notification of a page hidden while recording (interruption-notice.ts). */
export interface BackgroundNotice {
  hidden(): void;
  /** The page of the run is visible: no notice may stay in the tray, not even one left by an earlier page. */
  visible(): void;
}

export interface RunTrackerDeps {
  repository: RunRepository;
  location: LocationProvider;
  steps: StepProvider | null;
  wakeLock: WakeLockController;
  announcer: Announcer;
  backgroundNotice?: BackgroundNotice;
  locks: RunSessionLocks;
  clock: TrackerClock;
  lifecycle: TrackerLifecycle;
  newId(): string;
  /** After the finish event is stored (upload queue for a run of an account). */
  onFinished?(sessionId: string, ownerId: string | null): void;
  /** A local run was created, finished, restored or deleted. */
  onRunsChanged?(): void;
  /** Account the page resolves now (undefined while unknown): the owner of a run started now. See start(). */
  currentOwner?(): string | null | undefined;
  engineConfig?: EngineConfig;
}

export interface RunTrackerInstance extends RunTracker {
  /** Stops timers, sensors and listeners without writing anything (tests; a crash does the same). */
  dispose(): void;
}

// ---------------------------------------------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------------------------------------------

const IDLE_SIGNAL: RunTrackerSnapshot["signal"] = { signal: "idle", accuracyM: null, lastFixAt: null };

export const IDLE_SNAPSHOT: RunTrackerSnapshot = Object.freeze({
  phase: "idle",
  sessionId: null,
  ownerId: null,
  config: null,
  summary: null,
  signal: IDLE_SIGNAL,
  acquisition: { stableFixes: 0, ready: false, endsAt: null },
  lastPosition: null,
  trackVersion: 0,
  steps: { state: "off", source: "none" },
  storage: { state: "ok", lastSavedAt: null, pendingRecords: 0 },
  wakeLock: "inactive",
  intervals: null,
  goal: null,
  cadenceSpm: null,
  error: null,
  interruption: null,
}) as RunTrackerSnapshot;

/** Delays between retries of a failed write; the last one repeats. */
const WRITE_RETRY_MS = [1_000, 2_000, 5_000, 10_000, 30_000] as const;
/** The GPS acquisition stops by itself after this time without a start. */
export const ACQUISITION_MAX_MS = 10 * 60_000;
/** It also stops when the page stays hidden this long during the acquisition (the runner left the app). */
export const ACQUISITION_HIDDEN_MAX_MS = 2 * 60_000;
/** Motion data older than this: the sensor is silent (page hidden), steps are not sampled. */
const STEP_SILENCE_MS = 2_000;
/** Longest wait at the finish for the pedometer's last total (the first Android event after an unlock comes a moment later). */
export const STEP_CATCH_UP_MS = 1_500;
/** Settings that may change during a run (the others change the numbers of the replay). */
const LIVE_SETTINGS = ["voice", "vibrate", "keepScreenOn", "autoPause"] as const;
const EMPTY_TRACK: readonly TrackPoint[] = Object.freeze([]) as readonly TrackPoint[];

type OpenPhase = "recording" | "paused";

/** Provider callbacks kept to date an automatic restart (its `since` is at most a few seconds before its event). */
const STEP_HISTORY_MS = 60_000;

/** A provider callback; total null: from that moment the total is unknown (pedometer, page hidden or back). */
interface StepHistoryPoint {
  at: number;
  total: number | null;
}

const latestOf = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.max(a, b));

interface ActiveRun {
  id: string;
  ownerId: string | null;
  config: RunConfig;
  engine: RunEngine;
  /** The header to create if it is not stored yet. */
  initialHeader: RunSessionHeader;
  headerStored: boolean;
  headerDirty: boolean;
  nextSeq: number;
  pending: RunRecord[];
  finishRequested: boolean;
  finishStored: boolean;
  finishAt: number | null;
  /** The finish waits for the pedometer's last total (resolves false when the run went away meanwhile). */
  finishing: Promise<boolean> | null;
  /** A pause (or iOS's resume) waits for the pedometer's total (see holdFor): controls ignored, positions and page changes held. */
  holding: Promise<void> | null;
  heldFixes: RawFix[];
  discarded: boolean;
  lock: RunSessionLock | null;
  phases: IntervalPhase[];
  forced: ForcedPhaseChange[];
  hidden: boolean;
  /** When the page was last visible again after a hide (null: never hidden): the pedometer may owe steps since. */
  returnedAt: number | null;
  /** When the page was last hidden, whatever the location kind (null: never): the pedometer may owe steps since. */
  pageHiddenAt: number | null;
  /** Web GPS run hidden while recording: when (see LiveInterruption). */
  hiddenAt: number | null;
  /** When the last position arrived (some browsers keep the GPS of a hidden page: then nothing was interrupted). */
  lastFixAt: number | null;
  autoPause: AutoPauseDetector;
  deviceClock: ReturnType<typeof createClockOffsetEstimator>;
  // Steps
  stepsRunning: boolean;
  stepsState: StepsState;
  stepTotal: number;
  /** Recent (time, total) callbacks of the provider, in time order, to know the total at a past time (automatic pause and restart). */
  stepHistory: StepHistoryPoint[];
  /** Time of the last step sample written by this page (null: none). */
  stepSampledAt: number | null;
  /** Total of the sample at stepSampledAt. */
  stepSampledTotal: number;
  /**
   * Set when the provider (re)started and no sample was written since: the next sample writes the baseline first, dated
   * here (moved forward until the first motion event) or at the pedometer's origin (stepOriginOf).
   */
  stepOrigin: number | null;
  /** The sensor went silent: the next sample is a new baseline. */
  stepSilent: boolean;
  stepDataTimer: unknown;
  // Announcements
  announcedLaps: number;
  goalRatio: number | null;
  goalReached: boolean;
  announcedPhase: number | null;
}

const isOpen = (phase: RunTrackerPhase): phase is OpenPhase => phase === "recording" || phase === "paused";
const isBusyPhase = (phase: RunTrackerPhase) => isOpen(phase) || phase === "finishing";

const isFinishRecord = (record: RunRecord) => record.kind === "event" && record.type === "finish";

function cloneConfig(config: RunConfig): RunConfig {
  return JSON.parse(JSON.stringify(config)) as RunConfig;
}

// ---------------------------------------------------------------------------------------------------------------
// Tracker
// ---------------------------------------------------------------------------------------------------------------

export function createRunTracker(deps: RunTrackerDeps): RunTrackerInstance {
  const { repository, location, clock, announcer } = deps;
  const engineConfig = deps.engineConfig ?? DEFAULT_ENGINE_CONFIG;

  const listeners = new Set<() => void>();
  let snapshot: RunTrackerSnapshot = { ...IDLE_SNAPSHOT, wakeLock: deps.wakeLock.state() };
  let snapshotKey = "";

  let phase: RunTrackerPhase = "idle";
  let prepared: { config: RunConfig; ownerId: string | null } | null = null;
  let run: ActiveRun | null = null;
  let operation = false;

  // Acquisition (before the start): a throwaway engine gives the same signal rules as the run. It keeps giving the
  // signal after the start until the run engine has its own first position (no "searching" flash at the start).
  let preview: RunEngine | null = null;
  let previewSeq = 0;
  let acquisition = { stableFixes: 0, ready: false };
  let preStartSteps: StepsState = "off";
  // Bounds of the acquisition (see the file header)
  let acquisitionEndsAt: number | null = null;
  let acquisitionTimer: unknown = null;
  let hiddenSince: number | null = null;
  let hiddenTimer: unknown = null;

  let gpsError: "denied" | "unavailable" | "unsupported" | null = null;
  let storageState: RunTrackerSnapshot["storage"]["state"] = "ok";
  let lastSavedAt: number | null = null;
  let writeFailures = 0;
  let retryTimer: unknown = null;
  let formatter: AnnouncementFormatter | null = null;
  let persistenceRequested = false;
  let lastSummary: RunSummary | null = null;

  let writeChain: Promise<unknown> = Promise.resolve();
  let stopTick: (() => void) | null = null;
  let stopFlushTimer: (() => void) | null = null;
  let stopStepTimer: (() => void) | null = null;
  let stopLifecycle: (() => void) | null = null;

  let interruption: LiveInterruption | null = null;
  /**
   * The interruption being measured: the engine's gaps from this index on (those recorded after the return) that end
   * after the last position seen before the return.
   */
  let interruptionGapsFrom = 0;
  let interruptionSilenceFrom = 0;
  /** The black screen is locked (holdScreen): the wake lock is held whatever settings.keepScreenOn says. */
  let screenHeld = false;
  /** The wake lock is wanted during the run: the setting, or the locked black screen. */
  const screenWanted = (settings: RunSettings) => settings.keepScreenOn || screenHeld;

  let wakeLockState = deps.wakeLock.state();
  const stopWakeLockListener = deps.wakeLock.subscribe((state) => {
    const previous = wakeLockState;
    wakeLockState = state;
    // Lost on a visible page and refused again (wake-lock.ts): the screen will go off, and with it a browser's GPS
    if (previous === "active" && state === "denied") onScreenLost();
    refresh();
  });

  // -------------------------------------------------------------------------------------------------------------
  // Snapshot
  // -------------------------------------------------------------------------------------------------------------

  const emit = () => {
    for (const listener of [...listeners]) listener();
  };

  const currentSignal = (now: number): RunTrackerSnapshot["signal"] => {
    const config = run?.config ?? prepared?.config ?? null;
    if (!config || config.mode === "treadmill" || phase === "idle" || phase === "finishing" || phase === "finished") return IDLE_SIGNAL;
    const engine = signalEngine();
    const computed = engine ? engine.signal(now) : { signal: "searching" as GpsSignal, accuracyM: null, lastFixAt: null };
    if (gpsError) return { ...computed, signal: gpsError };
    return computed;
  };

  const currentError = (config: RunConfig | null): RunTrackerSnapshot["error"] => {
    const gps = config && config.mode !== "treadmill" && phase !== "idle" && phase !== "finished" ? gpsError : null;
    if (gps === "denied") return "gps_denied";
    if (gps === "unsupported") return "gps_unsupported";
    if (storageState !== "ok" && run) return "storage";
    if (gps === "unavailable") return "gps_unavailable";
    return null;
  };

  const signalEngine = (): RunEngine | null => (run && (run.engine.lastFix() || !preview) ? run.engine : preview);

  /** Position of the runner in an interval plan: active time and live distance. */
  const planPosition = (summary: RunSummary) => ({ activeMs: summary.activeMs, distanceM: liveDistanceOf(summary) });

  const lastPositionOf = (fix: RawFix | null): RunTrackerSnapshot["lastPosition"] =>
    fix ? { lat: fix.lat, lon: fix.lon, accuracy: fix.accuracy } : null;

  /** Recomputes the snapshot; emits only when something changed. */
  function refresh(options: { announce?: boolean } = {}) {
    const now = clock.now();
    const config = run?.config ?? prepared?.config ?? null;
    let summary: RunSummary | null = null;
    let intervals: IntervalProgress | null = null;
    let goal: RunTrackerSnapshot["goal"] = null;
    let cadenceSpm: number | null = null;
    let steps: RunTrackerSnapshot["steps"] = { state: preStartSteps, source: "none" };

    if (run) {
      summary = phase === "finished" && lastSummary ? lastSummary : run.engine.summary(run.finishAt ?? now);
      lastSummary = summary;
      goal = goalProgress(run.config.goal, summary);
      if (run.phases.length > 0) intervals = intervalProgress(run.phases, run.engine.track(), planPosition(summary), run.forced);
      const provider = deps.steps;
      if (run.stepsRunning && provider) {
        // The current GPS pace tells the steps from the strides (model/step-detector.ts); none on a treadmill
        const pace = run.config.mode !== "treadmill" && summary.status === "recording" ? summary.currentPaceSecPerKm : null;
        provider.speedHint(pace !== null && pace > 0 ? 1000 / pace : null, now);
        if (provider.hasData()) run.stepsState = "active";
        cadenceSpm = run.stepsState === "active" ? provider.cadenceSpm(now) : null;
      }
      steps = { state: run.stepsState, source: run.stepsRunning && run.stepsState === "active" && provider ? provider.source : "none" };
      // On hold: nothing is written before the pause dated at the tap (an event never goes back in time)
      if (options.announce && isOpen(phase) && !run.holding) checkAnnouncements(run, summary, goal, intervals);
      if (interruption && !interruption.measured) measureInterruption(interruption, summary);
    }

    const engine = signalEngine();
    const next: RunTrackerSnapshot = {
      phase,
      sessionId: run?.id ?? null,
      // A guest run (ownerId null) never shows the owner of the preparation
      ownerId: run ? run.ownerId : (prepared?.ownerId ?? null),
      config,
      summary,
      signal: currentSignal(now),
      acquisition: { ...acquisition, endsAt: phase === "acquiring" && !run ? acquisitionEndsAt : null },
      lastPosition: engine && config?.mode !== "treadmill" ? lastPositionOf(engine.lastFix()) : null,
      trackVersion: run ? run.engine.track().length : 0,
      steps,
      storage: { state: storageState, lastSavedAt, pendingRecords: run?.pending.length ?? 0 },
      wakeLock: deps.wakeLock.state(),
      intervals,
      goal,
      cadenceSpm,
      error: currentError(config),
      interruption,
    };
    // The summary is a new object at every computation: compare everything else by value, the summary by content
    const key = JSON.stringify(next);
    if (key === snapshotKey) return;
    snapshotKey = key;
    snapshot = next;
    emit();
  }

  // -------------------------------------------------------------------------------------------------------------
  // Timers
  // -------------------------------------------------------------------------------------------------------------

  const every = (ms: number, task: () => void) => {
    let handle: unknown = null;
    let stopped = false;
    const schedule = () => {
      handle = clock.setTimeout(() => {
        if (stopped) return;
        task();
        schedule();
      }, ms);
    };
    schedule();
    return () => {
      stopped = true;
      if (handle !== null) clock.clearTimeout(handle);
    };
  };

  const startTick = () => {
    if (!stopTick) stopTick = every(UI_REFRESH_MS, () => refresh({ announce: true }));
  };

  /** A write failed and its retry is scheduled: only the retry schedule and explicit flushes write meanwhile. */
  const writesBackingOff = () => writeFailures > 0 || retryTimer !== null;

  const startRunTimers = () => {
    startTick();
    if (!stopFlushTimer) {
      stopFlushTimer = every(RECORD_FLUSH_MS, () => {
        if (run && (run.pending.length > 0 || run.headerDirty) && !writesBackingOff()) void flush();
      });
    }
    if (!stopStepTimer) {
      stopStepTimer = every(STEP_SAMPLE_MS, () => {
        if (run && phase === "recording") sampleSteps(run);
      });
    }
    if (!stopLifecycle) stopLifecycle = deps.lifecycle.subscribe(onLifecycle);
  };

  const stopAllTimers = () => {
    for (const stop of [stopTick, stopFlushTimer, stopStepTimer, stopLifecycle]) stop?.();
    stopTick = null;
    stopFlushTimer = null;
    stopStepTimer = null;
    stopLifecycle = null;
  };

  // -------------------------------------------------------------------------------------------------------------
  // Records
  // -------------------------------------------------------------------------------------------------------------

  /** Applies a record to the engine (and remembers the position of manual phase changes). */
  const applyRecord = (target: ActiveRun, record: RunRecord) => {
    target.engine.apply(record);
    if (record.kind === "event" && record.type === "phase") {
      target.forced.push({
        ...planPosition(target.engine.summary(record.at)),
        ...(typeof record.data?.phaseIndex === "number" ? { phaseIndex: record.data.phaseIndex } : {}),
      });
    }
  };

  type NewRecord = Omit<RunEventRecord, "seq"> | Omit<RunFixRecord, "seq"> | Omit<RunStepRecord, "seq">;

  const push = (target: ActiveRun, record: NewRecord): RunRecord => {
    const full = { ...record, seq: target.nextSeq++ } as RunRecord;
    target.pending.push(full);
    applyRecord(target, full);
    return full;
  };

  const pushEvent = (target: ActiveRun, type: RunEventType, at: number, data?: RunEventData) => {
    const event: Omit<RunEventRecord, "seq"> = data ? { kind: "event", type, at, data } : { kind: "event", type, at };
    return push(target, event);
  };

  const syncPhase = (target: ActiveRun) => {
    if (target.finishRequested) {
      phase = target.finishStored ? "finished" : "finishing";
      return;
    }
    const status = target.engine.status();
    phase = status === "paused" ? "paused" : "recording";
  };

  // -------------------------------------------------------------------------------------------------------------
  // Writing
  // -------------------------------------------------------------------------------------------------------------

  const headerPatch = (target: ActiveRun, batch: readonly RunRecord[], now: number): Partial<RunSessionHeader> => {
    const finishing = target.finishStored || batch.some(isFinishRecord);
    const engineStatus = target.engine.status();
    let status: RunStatus;
    if (finishing) status = "finished";
    else if (engineStatus === "finished") status = "finishing";
    else status = engineStatus === "paused" ? "paused" : "recording";
    const summary = target.engine.summary(finishing && target.finishAt !== null ? target.finishAt : now);
    return { status, summary, updatedAt: now, config: target.config };
  };

  const ensureHeader = async (target: ActiveRun) => {
    if (target.headerStored) return;
    try {
      await repository.createSession(target.initialHeader);
    } catch (error) {
      // createSession refuses an existing id: a previous attempt may have succeeded before failing to answer
      const existing = await repository.getSession(target.id).catch(() => null);
      if (!existing) throw error;
    }
    target.headerStored = true;
  };

  const scheduleRetry = (target: ActiveRun) => {
    if (retryTimer !== null) return;
    const delay = WRITE_RETRY_MS[Math.min(writeFailures, WRITE_RETRY_MS.length) - 1] ?? WRITE_RETRY_MS[0];
    retryTimer = clock.setTimeout(() => {
      retryTimer = null;
      if (run === target && !target.discarded) void flush();
    }, delay);
  };

  const completeFinish = (target: ActiveRun) => {
    if (run !== target || phase === "finished") return;
    phase = "finished";
    lastSummary = target.engine.summary(target.finishAt ?? clock.now());
    stopAllTimers();
    target.lock?.release();
    target.lock = null;
    refresh();
    deps.onFinished?.(target.id, target.ownerId);
    deps.onRunsChanged?.();
  };

  const writePending = async (target: ActiveRun): Promise<boolean> => {
    if (target.discarded) return true;
    if (target.pending.length === 0 && target.headerStored && !target.headerDirty) return true;
    const batch = target.pending.slice();
    const now = clock.now();
    try {
      await ensureHeader(target);
      await repository.appendRecords(target.id, batch, headerPatch(target, batch, now));
    } catch (error) {
      if (target.discarded) return false;
      writeFailures++;
      const code = error && typeof error === "object" && "code" in error ? (error as { code?: unknown }).code : null;
      storageState = code === "quota" ? "quota" : "error";
      scheduleRetry(target);
      refresh();
      return false;
    }
    // Records only ever join the end of the buffer, and writes are serialized: the batch is its head
    target.pending.splice(0, batch.length);
    target.headerDirty = false;
    if (batch.some(isFinishRecord)) target.finishStored = true;
    writeFailures = 0;
    storageState = "ok";
    lastSavedAt = now;
    if (retryTimer !== null) {
      clock.clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (target.finishStored && target.finishRequested) completeFinish(target);
    else refresh();
    return true;
  };

  /** Serialized writes: each call writes what is buffered when its turn comes. */
  function flush(): Promise<boolean> {
    const target = run;
    if (!target) return Promise.resolve(true);
    const result = writeChain.then(() => writePending(target));
    writeChain = result.catch(() => false);
    return result;
  }

  // -------------------------------------------------------------------------------------------------------------
  // Sensors
  // -------------------------------------------------------------------------------------------------------------

  const locationListener: LocationListener = {
    onFix: (fix) => onFix(fix),
    onError: (error) => onLocationError(error),
  };

  const startLocation = (config: RunConfig) => {
    if (config.mode === "treadmill") return;
    const support = location.support();
    if (!support.supported) {
      gpsError = "unsupported";
      return;
    }
    if (gpsError === "unsupported") gpsError = null;
    location.start(locationListener);
  };

  const stopLocation = () => {
    if (location.isActive()) location.stop();
  };

  /** Location updates left running by an earlier page (store app, see above); this page's own watch is kept. */
  const stopLeftoverLocation = () => {
    if (!location.isActive()) location.stopLeftover?.();
  };

  function onLocationError(error: LocationError) {
    if (error.code === "denied") gpsError = "denied";
    else if (error.code === "unavailable") gpsError = "unavailable";
    // A timeout alone is not an error to show: the signal becomes "searching" or "stale" by itself
    refresh();
  }

  function onFix(fix: RawFix) {
    if (gpsError === "denied" || gpsError === "unavailable") gpsError = null;
    const target = run;
    if (target && isOpen(phase) && !target.finishRequested) {
      if (target.config.mode === "treadmill") return;
      // A pause (or iOS's resume) waits for the pedometer: the position is recorded after it, never before it
      if (target.holding) {
        target.heldFixes.push(fix);
        return;
      }
      target.lastFixAt = clock.now();
      const record = push(target, { kind: "fix", ...fix }) as RunFixRecord;
      if (preview && target.engine.lastFix()) preview = null;
      if (target.config.settings.autoPause && autoPauseAvailable(target.config.mode)) handleAutoPause(target, record);
      // While the storage fails, every attempt rewrites the whole buffer: leave it to the retry schedule
      if (target.pending.length >= RECORD_FLUSH_MAX && !writesBackingOff()) void flush();
      return;
    }
    if (phase === "acquiring" && preview) {
      const status = preview.apply({ kind: "fix", seq: previewSeq++, ...fix });
      if (status === "paused") {
        const precise = fix.accuracy !== null && fix.accuracy <= engineConfig.acquisitionAccuracyM;
        const stableFixes = precise ? acquisition.stableFixes + 1 : 0;
        acquisition = { stableFixes, ready: stableFixes >= engineConfig.acquisitionFixes };
      }
    }
  }

  /** Engine-like time of a fix (device clock offset corrected), in the clock of the events. */
  const fixTime = (target: ActiveRun, fix: RunFixRecord) => {
    const shifted = fix.timestamp + target.deviceClock.observe(fix.timestamp, fix.receivedAt);
    return shifted > fix.receivedAt + engineConfig.futureToleranceMs ? fix.receivedAt : shifted;
  };

  function handleAutoPause(target: ActiveRun, fix: RunFixRecord) {
    const status = target.engine.status();
    const provider = deps.steps;
    // With a running step source, "no cadence" means "not stepping" (0); without one it stays unknown, and so does it in
    // a hidden page, which receives no step event (motion, and the pedometer of Android, stop with the screen)
    const stepping = target.stepsRunning && target.stepsState === "active" && provider && !target.hidden;
    const cadenceSpm = stepping ? (provider.cadenceSpm(clock.now()) ?? 0) : null;
    const decision: AutoPauseDecision = target.autoPause.update(
      { t: fixTime(target, fix), lat: fix.lat, lon: fix.lon, accuracy: fix.accuracy, speed: fix.speed, cadenceSpm },
      { recording: status === "recording", pausedAutomatically: status === "paused" && target.engine.pauseKind() === "auto" },
    );
    if (!decision) return;
    const now = clock.now();
    if (decision.action === "pause" && status === "recording") {
      const since = decision.since;
      if (!provider || provider.source !== "native" || !provider.hasData() || !stepsUnseen(target)) {
        writeAutoPause(target, now, since, undefined);
        return;
      }
      // The stretch the pause closes was not all seen (page hidden, or back without a sample since): iOS's exact count
      // at `since`, whatever the freshness; else, when the current total may not cover it (hidden, or lagging), the
      // last total known at or before `since` dated at its own callback, or at the last event when it came before
      // (see the file header)
      const known = () => (stepsLate(target) ? closingSteps(target, since) : undefined);
      const exact = provider.catchUpTo?.(since) ?? null;
      if (exact) {
        void holdFor(target, withinCatchUp(exact, null), (total) => {
          if (total === null) {
            writeAutoPause(target, now, since, known());
            return;
          }
          // The total of that moment for a restart dated after it (sampleStepsSince), never an earlier, lower one
          rememberStepTotal(target, since, total);
          writeAutoPause(target, now, since, { at: since, total });
        });
        return;
      }
      writeAutoPause(target, now, since, known());
      return;
    }
    if (decision.action !== "resume" || status !== "paused" || target.engine.pauseKind() !== "auto") return;
    pushEvent(target, "auto_resume", now, { since: decision.since });
    syncPhase(target);
    // The run restarts at `since`: the steps of the departure are counted from that moment when its total is known
    if (!sampleStepsSince(target, decision.since)) restartStepReference(target);
    sampleSteps(target);
    announce(target, [{ kind: "auto_resume" }]);
    refresh();
    void flush();
  }

  /**
   * The automatic pause decided at `at`, dated `since`. `known`: undefined when the step total covers the stretch (the
   * sample is taken now, as for any source); else the pedometer's last sample before the pause, at or before `since`
   * (null: unknown, the stretch is not covered).
   */
  function writeAutoPause(target: ActiveRun, at: number, since: number, known: { at: number; total: number } | null | undefined) {
    if (known === undefined) sampleSteps(target);
    else if (known !== null) sampleStepsAt(target, known.at, known.total);
    pushEvent(target, "auto_pause", at, { since });
    syncPhase(target);
    announce(target, [{ kind: "auto_pause" }]);
    refresh();
    void flush();
  }

  const startSteps = (target: ActiveRun, permission: MotionPermission | undefined) => {
    const provider = deps.steps;
    target.stepsRunning = false;
    if (!target.config.settings.countSteps) {
      target.stepsState = "off";
      return;
    }
    const support = provider?.support();
    if (!provider || !support?.supported) {
      target.stepsState = "unavailable";
      return;
    }
    if (permission === "denied" || permission === "unsupported") {
      target.stepsState = permission === "denied" ? "denied" : "unavailable";
      return;
    }
    if (support.needsPermission && permission !== "granted") {
      target.stepsState = "needs_permission";
      return;
    }
    target.stepTotal = 0;
    target.stepOrigin = clock.now();
    target.stepSilent = false;
    target.stepHistory = [{ at: target.stepOrigin, total: 0 }];
    target.stepSampledAt = null;
    target.stepSampledTotal = 0;
    provider.start((total, at) => {
      if (!Number.isFinite(total) || total < 0) return;
      target.stepTotal = total;
      if (Number.isFinite(at)) rememberStepTotal(target, at, total);
    });
    target.stepsRunning = true;
    target.stepsState = "active";
    if (target.stepDataTimer !== null) clock.clearTimeout(target.stepDataTimer);
    target.stepDataTimer = clock.setTimeout(() => {
      target.stepDataTimer = null;
      if (run === target && target.stepsRunning && !provider.hasData()) {
        target.stepsState = "unavailable";
        refresh();
      }
    }, STEP_DATA_TIMEOUT_MS);
  };

  const stopSteps = (target: ActiveRun) => {
    if (target.stepDataTimer !== null) clock.clearTimeout(target.stepDataTimer);
    target.stepDataTimer = null;
    if (target.stepsRunning) deps.steps?.stop();
    target.stepsRunning = false;
    if (target.stepsState === "active") target.stepsState = "off";
  };

  /**
   * After a resume the engine has no step reference (dropped at the pause), and steps may have been counted during
   * the pause: the next sample must be a baseline with the current total, never the origin of the provider. Without
   * data yet, the origin stays when the count starts with the first event (motion estimate, Android), not when it
   * began before the pause (iOS: its first update will carry the steps of the pause).
   */
  const restartStepReference = (target: ActiveRun) => {
    const provider = deps.steps;
    if (target.stepOrigin === null || !provider) return;
    const origin = provider.originAt ? provider.originAt() : target.stepOrigin;
    if (provider.hasData() || (provider.source === "native" && origin !== null)) {
      target.stepOrigin = null;
      target.stepSilent = true;
    }
  };

  /**
   * Keeps the provider callbacks of the last STEP_HISTORY_MS in time order, and the last one before them (the total at
   * any time since). `total` null: unknown from `at` until the next callback (the pedometer's page hidden or back).
   */
  const rememberStepTotal = (target: ActiveRun, at: number, total: number | null) => {
    const history = target.stepHistory;
    let index = history.length;
    while (index > 0 && history[index - 1].at > at) index--;
    history.splice(index, 0, { at, total });
    const latest = history[history.length - 1].at;
    while (history.length > 1 && history[1].at < latest - STEP_HISTORY_MS) history.shift();
  };

  /** Provider total at a past time (the last callback at or before it); null when unknown then or when the provider started after it. */
  const stepTotalAt = (target: ActiveRun, at: number): number | null => {
    let total: number | null = null;
    for (const point of target.stepHistory) if (point.at <= at) total = point.total;
    return total;
  };

  /** The last callback at or before `at` that told a total (the unknown marks of a hide or a return skipped); null when none. */
  const lastKnownStepTotal = (target: ActiveRun, at: number): { at: number; total: number } | null => {
    let known: { at: number; total: number } | null = null;
    for (const point of target.stepHistory) if (point.at <= at && point.total !== null) known = { at: point.at, total: point.total };
    return known;
  };

  /** The page was hidden or came back: the pedometer's total is unknown from now until its next event (stepTotalAt). */
  const markStepsUnknown = (target: ActiveRun, at: number) => {
    if (target.stepsRunning && deps.steps?.source === "native") rememberStepTotal(target, at, null);
  };

  /**
   * Since when the pedometer's total may lag: the page was hidden, or came back, after its last event (or the end of
   * its last exact count). null when it is fresh, and for the motion estimate (its own silence rule).
   */
  const stepsStaleSince = (target: ActiveRun): number | null => {
    const provider = deps.steps;
    if (!provider || provider.source !== "native") return null;
    const changedAt = latestOf(target.pageHiddenAt, target.returnedAt);
    if (changedAt === null) return null;
    const knownAt = provider.lastDataAt();
    return knownAt !== null && knownAt > changedAt ? null : changedAt;
  };

  /**
   * The pedometer's current total may not cover up to now: the page is hidden (its events may stop at any moment, the
   * patched Android's included), or the total lags (stepsStaleSince). Never for the motion estimate.
   */
  const stepsLate = (target: ActiveRun) => deps.steps?.source === "native" && (target.hidden || stepsStaleSince(target) !== null);

  /** Not all the stretch since the pedometer's last sample was seen: late, or back without a sample since the return. */
  const stepsUnseen = (target: ActiveRun) =>
    stepsLate(target) || (target.returnedAt !== null && (target.stepSampledAt === null || target.stepSampledAt <= target.returnedAt));

  /**
   * The pedometer's last sample before an automatic pause dated `since`, when its current total may not cover the
   * stretch: at its last event with the total then when that event came before `since`; else (an event came after
   * `since`) the last total known at or before `since`, dated at its own callback, never at `since`: the system may
   * have held the events of the locked screen, and a batch delivered after `since` does not tell how many of its steps
   * came before it. The coverage never runs past a total the page received. null: unknown.
   */
  const closingSteps = (target: ActiveRun, since: number): { at: number; total: number } | null => {
    const lastData = deps.steps?.lastDataAt() ?? null;
    if (lastData === null) return null;
    if (since >= lastData) return { at: lastData, total: target.stepTotal };
    return lastKnownStepTotal(target, since);
  };

  /**
   * When the provider's total was 0, for the origin baseline of a sample dated `at`: the moment the pedometer tells
   * (originAt: iOS's measurement start, whose first update may carry the steps of a locked screen; Android's first
   * event), else target.stepOrigin (the motion estimate counts from its first event, its origin moves until then).
   */
  const stepOriginOf = (target: ActiveRun, origin: number, at: number) => {
    const provider = deps.steps;
    const told = provider?.source === "native" ? (provider.originAt?.() ?? null) : null;
    return Math.min(at, told !== null && Number.isFinite(told) ? Math.max(origin, told) : origin);
  };

  const pushSteps = (target: ActiveRun, at: number, total: number, source: RunStepRecord["source"], baseline = false) => {
    push(target, baseline ? { kind: "steps", at, total, source, baseline: true } : { kind: "steps", at, total, source });
    if (target.stepSampledAt === null || at >= target.stepSampledAt) {
      target.stepSampledAt = at;
      target.stepSampledTotal = total;
    }
  };

  /**
   * A sample dated `at` with `total` in the past (the last event, a known total) closes nothing new: it comes before
   * the last sample, or at its time without more steps (an event of the same millisecond as that sample, after it, does).
   */
  const sampledSince = (target: ActiveRun, at: number, total: number) =>
    target.stepSampledAt !== null && (at < target.stepSampledAt || (at === target.stepSampledAt && total <= target.stepSampledTotal));

  /**
   * The run restarted automatically at `since`, before its auto_resume event: writes the reference sample of that
   * moment (a sample dated `since` with the provider total then, a baseline for the motion estimate; the pedometer's
   * closes a stretch carried across the pause), so the steps of the departure are counted like its distance. False
   * when that total is unknown (sensor silent, provider started later): the first sample after the auto_resume is then
   * the reference, as after a manual resume (or closes the carried stretch).
   */
  const sampleStepsSince = (target: ActiveRun, since: number) => {
    const provider = deps.steps;
    if (!target.stepsRunning || !provider || !provider.hasData() || target.engine.status() !== "recording") return false;
    let total: number | null;
    if (provider.source === "native") {
      // The pedometer's last total is never silent, only late (see the file header). Its total at `since` is that of
      // its last callback before it, only when the page stayed visible since that callback: a hidden page's events
      // may be held (then delivered with the steps of the pause) or stop, and a hide or a return makes it unknown
      const known = target.hidden ? null : lastKnownStepTotal(target, since);
      const changedAt = latestOf(target.pageHiddenAt, target.returnedAt);
      if (known === null || (changedAt !== null && changedAt >= known.at)) return false;
      total = known.total;
    } else {
      const lastData = provider.lastDataAt();
      if (lastData === null || clock.now() - lastData > STEP_SILENCE_MS) return false;
      total = stepTotalAt(target, since);
    }
    if (total === null) return false;
    // The pedometer's: an ordinary sample, so it closes a stretch the engine carried across the pause (engine/steps.ts);
    // with no carried reference it is the reference, exactly like a baseline. The motion estimate's stays a baseline
    pushSteps(target, since, total, provider.source, provider.source !== "native");
    target.stepOrigin = null;
    target.stepSilent = false;
    return true;
  };

  /**
   * Writes a step sample when motion data flows, or the pedometer's total (see the file header for the baseline rules).
   * Only while recording, or for `pausedFinish` (finishAutoPaused). `at`: its date when not now (the tap of the
   * finish). `unanswered`: the pedometer's catch-up did not answer in time, its total is only known up to its last
   * event (iOS's lagging updates), like a hidden page's.
   */
  function sampleSteps(target: ActiveRun, at?: number, unanswered = false, pausedFinish = false) {
    const provider = deps.steps;
    if (!target.stepsRunning || !provider || target.finishRequested || target.holding) return;
    const recording = target.engine.status() === "recording";
    if (!recording && !pausedFinish) return;
    // The finish of an automatic pause only closes a stretch the engine carried: never an origin or a new reference
    if (!recording && (target.stepOrigin !== null || target.stepSilent)) return;
    const now = clock.now();
    const native = provider.source === "native";
    if (!provider.hasData()) {
      // No motion event yet: no step can have been counted, the origin simply moves forward. Not the pedometer's: it
      // tells its own (originAt), and iOS's first update carries every step since the start of its measurement
      if (target.stepOrigin !== null && !native) target.stepOrigin = now;
      return;
    }
    const lastData = provider.lastDataAt();
    let sampleAt = at ?? now;
    // The pedometer counts on while no event reaches the page: its total is never silent, only late. A hidden page
    // (and the sample of its return) knows it only up to the last event, which may be the last one for a while (the
    // system stops delivering them), and so does a catch-up that did not answer (iOS's updates lag behind the tap):
    // the interval it closes ends there, never later
    const upToLastData = native && (target.hidden || unanswered);
    if (!native) {
      if (lastData === null || now - lastData > STEP_SILENCE_MS) {
        target.stepSilent = true;
        return;
      }
    } else if (upToLastData) {
      if (lastData === null) return;
      sampleAt = Math.min(sampleAt, lastData);
    }
    const source = provider.source;
    // A lagging total of the pedometer closes no interval: the reference stays, the next fresh total closes the stretch
    const stale = stepsStaleSince(target) !== null;
    if (target.stepOrigin !== null) {
      // Total 0 at the provider's origin: exact, even while the total lags
      pushSteps(target, stepOriginOf(target, target.stepOrigin, sampleAt), 0, source, true);
      target.stepOrigin = null;
      target.stepSilent = false;
    } else if (target.stepSilent) {
      // Never a lagging total as a new reference: the steps it lacks (of a pause) would be counted after it. A new
      // reference claims no coverage before it: dated now, even in a hidden page
      if (stale) return;
      pushSteps(target, at ?? now, target.stepTotal, source, true);
      target.stepSilent = false;
      return;
    }
    if (stale) return;
    // Dated at the last event (hidden page, unanswered catch-up): only when it tells more than the last sample
    if (upToLastData && sampledSince(target, sampleAt, target.stepTotal)) return;
    pushSteps(target, sampleAt, target.stepTotal, source);
  }

  /**
   * A sample of a total known at the past moment `at` (an automatic pause dated in the past while the current total
   * may not cover it). Only when it closes an interval after the last sample of this page.
   */
  function sampleStepsAt(target: ActiveRun, at: number, total: number) {
    const provider = deps.steps;
    if (!target.stepsRunning || !provider || !provider.hasData() || target.engine.status() !== "recording") return;
    if (target.stepSilent || sampledSince(target, at, total)) return;
    if (target.stepOrigin !== null) {
      const origin = stepOriginOf(target, target.stepOrigin, at);
      if (origin >= at) return;
      pushSteps(target, origin, 0, provider.source, true);
      target.stepOrigin = null;
    }
    pushSteps(target, at, total, provider.source);
  }

  /** `pending`, or `fallback` after STEP_CATCH_UP_MS (a pedometer that does not answer). Never rejects. */
  const withinCatchUp = <T>(pending: Promise<T>, fallback: T): Promise<T> =>
    new Promise<T>((resolve) => {
      const timer = clock.setTimeout(() => resolve(fallback), STEP_CATCH_UP_MS);
      const settle = (value: T) => {
        clock.clearTimeout(timer);
        resolve(value);
      };
      void pending.then(settle, () => settle(fallback));
    });

  /**
   * The pedometer may still owe steps (counted with the screen locked, not delivered yet, or iOS's updates lagging):
   * it brings its total up to date before the last sample, within STEP_CATCH_UP_MS. Resolves true when its total is
   * then known up to `at` (lastDataAt()), false when it did not answer in time (or answered no count). Null when there
   * is nothing to wait for, and before its first measurement: a pedometer that never reported keeps its steps
   * unavailable, an exact count never creates the first samples of a run. `staleSince` defaults to the page's
   * (stepsStaleSince); null asks only what is no matter of freshness (iOS's exact count; Android answers null).
   * Only while recording, or for `pausedFinish` (finishAutoPaused).
   */
  const stepCatchUp = (
    target: ActiveRun,
    at: number,
    staleSince = stepsStaleSince(target),
    pausedFinish = false,
  ): Promise<boolean> | null => {
    const provider = deps.steps;
    if (!target.stepsRunning || !provider?.catchUp || provider.source !== "native" || !provider.hasData()) return null;
    if (target.engine.status() !== "recording" && !pausedFinish) return null;
    const pending = provider.catchUp(at, staleSince);
    if (!pending) return null;
    const knownUpToAt = () => {
      const knownAt = provider.lastDataAt();
      return knownAt !== null && knownAt >= at;
    };
    return withinCatchUp(pending.then(knownUpToAt), false);
  };

  /**
   * A pause (or iOS's resume) waits for the pedometer's total (`pending`, already bounded): meanwhile the run is on
   * hold (controls ignored, nothing sampled or announced, positions and page changes applied after), then `write`
   * runs, unless the run went away or ended meanwhile.
   */
  function holdFor<T>(target: ActiveRun, pending: Promise<T>, write: (value: T) => void): Promise<void> {
    const held = pending.then((value) => {
      target.holding = null;
      const fixes = target.heldFixes;
      target.heldFixes = [];
      if (run !== target || target.discarded || target.finishRequested) return;
      write(value);
      for (const fix of fixes) onFix(fix);
    });
    target.holding = held;
    return held;
  }

  /**
   * Last step sample and pause event, both at `at` (the tap). `unanswered`: the pedometer's catch-up did not answer in
   * time, the sample is dated at its last event (see sampleSteps).
   */
  const writePause = (target: ActiveRun, at: number, unanswered = false) => {
    sampleSteps(target, at, unanswered);
    pushEvent(target, "pause", at);
    syncPhase(target);
    refresh();
  };

  /**
   * The reference of the stretch a resume opens, the resume event already written at `at` (the tap): iOS's exact count
   * up to the tap when it answered (`answered`, its total and its date known up to the tap), dated there; else the
   * sample of the moment.
   */
  const writeResumeReference = (target: ActiveRun, at: number, answered: boolean) => {
    if (answered) sampleSteps(target, at);
    else sampleSteps(target);
  };

  /**
   * A finish during an automatic pause also writes the pedometer's last sample (received while paused, never counted
   * by itself): the engine closes with it a stretch it carried across the pause (engine/steps.ts). Never for the
   * motion estimate nor a manual pause, whose reference the engine always drops.
   */
  const finishAutoPaused = (target: ActiveRun) =>
    deps.steps?.source === "native" && target.engine.status() === "paused" && target.engine.pauseKind() === "auto";

  /** Last step sample, sensors off, finish event, all at `at`: no position may follow the finish event. */
  const writeFinish = (target: ActiveRun, at: number, unanswered = false) => {
    sampleSteps(target, at, unanswered, finishAutoPaused(target));
    stopSensors(target);
    pushEvent(target, "finish", at);
    target.finishRequested = true;
    target.finishAt = at;
    syncPhase(target);
    refresh();
  };

  const stopSensors = (target: ActiveRun) => {
    stopLocation();
    stopSteps(target);
    screenHeld = false;
    void deps.wakeLock.disable();
  };

  // -------------------------------------------------------------------------------------------------------------
  // Announcements
  // -------------------------------------------------------------------------------------------------------------

  function announce(target: ActiveRun, events: AnnouncementEvent[]) {
    const { voice, vibrate } = target.config.settings;
    if (events.length === 0 || (!voice && !vibrate)) return;
    const texts: string[] = [];
    for (const event of events) {
      try {
        const text = formatter?.(event) ?? null;
        if (text && text.trim()) texts.push(text.trim());
      } catch {
        // A formatter error must never break the run
      }
    }
    try {
      announcer.announce(texts.length > 0 ? texts.join(" ") : null, { voice, vibrate });
    } catch {
      // ignore
    }
  }

  /**
   * A warning about the tracking itself, not an announcement: it always vibrates (the phone may be in a pocket). With
   * the voice on, the text is said (a beep when it cannot be); with `beepWithoutVoice`, a beep replaces it when the
   * voice is off (a text-less announcement is a beep).
   */
  function warn(target: ActiveRun, event: AnnouncementEvent, options: { beepWithoutVoice: boolean }) {
    let text: string | null = null;
    try {
      text = formatter?.(event)?.trim() || null;
    } catch {
      // A formatter error must never break the run
    }
    const { voice } = target.config.settings;
    try {
      if (voice) announcer.announce(text, { voice: true, vibrate: true });
      else announcer.announce(null, { voice: options.beepWithoutVoice, vibrate: true });
    } catch {
      // ignore
    }
  }

  /** The wake lock is gone on a visible page while recording (see the subscription above). */
  function onScreenLost() {
    const target = run;
    if (!target || phase !== "recording" || target.hidden || target.finishRequested || !screenWanted(target.config.settings)) return;
    warn(target, { kind: "screen_lost" }, { beepWithoutVoice: true });
  }

  /** The page is visible again after a hide while recording: what the browser did not observe (see LiveInterruption). */
  function noteReturn(target: ActiveRun, now: number) {
    const hiddenAt = target.hiddenAt;
    target.hiddenAt = null;
    if (hiddenAt === null || phase !== "recording") return;
    const lastSeen = Math.max(hiddenAt, target.lastFixAt ?? hiddenAt);
    // Positions kept coming, or too short a silence to open a gap: everything is counted
    if (now - lastSeen <= engineConfig.gapMs) return;
    interruption = { hiddenAt, returnedAt: now, measured: false, gapMs: null, straightLineM: null };
    // The gap of this silence is recorded at the first accepted position after the return: a gap already there was
    // made while the browser still sent positions to the hidden page (a short hole, then the real one)
    interruptionGapsFrom = target.engine.summary(now).gaps.length;
    interruptionSilenceFrom = lastSeen;
    warn(target, { kind: "interrupted", durationMs: now - lastSeen }, { beepWithoutVoice: false });
  }

  /** The engine recorded the gap(s) of the interruption at the first accepted position after the return. */
  function measureInterruption(current: LiveInterruption, summary: RunSummary) {
    const gaps = summary.gaps.slice(interruptionGapsFrom).filter((gap) => gap.to > interruptionSilenceFrom);
    if (gaps.length === 0) return;
    const lines = gaps.map((gap) => gap.straightLineM).filter((value): value is number => value !== null && Number.isFinite(value));
    interruption = {
      ...current,
      measured: true,
      gapMs: gaps.reduce((total, gap) => total + Math.max(0, gap.to - gap.from), 0),
      straightLineM: lines.length > 0 ? lines.reduce((total, value) => total + value, 0) : null,
    };
  }

  function checkAnnouncements(
    target: ActiveRun,
    summary: RunSummary,
    goal: RunTrackerSnapshot["goal"],
    intervals: IntervalProgress | null,
  ) {
    const events: AnnouncementEvent[] = [];
    if (intervals) {
      for (const item of announcementsToMake(target.announcedPhase, intervals)) {
        events.push(item.kind === "done" ? { kind: "intervals_done" } : { kind: "phase", phase: item.phase, phaseIndex: item.phaseIndex });
      }
      target.announcedPhase = Math.max(target.announcedPhase ?? -1, intervals.phaseIndex);
    }
    if (goal) {
      const marks = goalMilestones(target.goalRatio, goal.ratio);
      target.goalRatio = goal.ratio;
      if (goal.reached && !target.goalReached) {
        target.goalReached = true;
        pushEvent(target, "goal_reached", clock.now());
        void flush();
        events.push({ kind: "goal_reached" });
      } else if (marks.length > 0 && marks[marks.length - 1] < 100) {
        events.push({ kind: "goal", milestone: marks[marks.length - 1] });
      }
    }
    const laps = summary.laps.filter((lap) => lap.kind !== "final");
    if (laps.length > target.announcedLaps) {
      target.announcedLaps = laps.length;
      // Only the last lap: after a suspension the runner hears where they are, not a list
      events.push({ kind: "lap", lap: laps[laps.length - 1] });
    }
    announce(target, events);
  }

  /** Markers set to the current state without speaking (start of a restore). */
  const silenceAnnouncements = (target: ActiveRun, now: number) => {
    const summary = target.engine.summary(now);
    target.announcedLaps = summary.laps.filter((lap) => lap.kind !== "final").length;
    const goal = goalProgress(target.config.goal, summary);
    target.goalRatio = goal ? goal.ratio : null;
    target.goalReached = goal?.reached ?? false;
    if (target.phases.length > 0) {
      const progress = intervalProgress(target.phases, target.engine.track(), planPosition(summary), target.forced);
      target.announcedPhase = progress.phaseIndex;
    }
  };

  // -------------------------------------------------------------------------------------------------------------
  // Page lifecycle
  // -------------------------------------------------------------------------------------------------------------

  function onLifecycle(event: LifecycleEvent) {
    const target = run;
    if (!target && phase === "acquiring") {
      onAcquisitionLifecycle(event);
      return;
    }
    if (!target || target.finishRequested || !isOpen(phase)) {
      if (event !== "visible" && target && target.pending.length > 0) void flush();
      return;
    }
    if (target.holding) {
      // A pause (or a resume) dated at the tap is being written: this change comes after it (its time is that of its turn)
      if (event !== "visible" && target.pending.length > 0) void flush();
      const replay = () => onLifecycle(event);
      void target.holding.then(replay, replay);
      return;
    }
    const now = clock.now();
    const browserGps = location.kind === "web" && target.config.mode !== "treadmill";
    if (event === "visible") {
      if (!target.hidden) return;
      // The pedometer's last total of the hidden time, when events came since the hide (patched Android): dated at its
      // last event (still hidden here), the time after it is not known to be complete
      if (deps.steps?.source === "native") sampleSteps(target);
      target.hidden = false;
      // Android's pedometer may deliver the steps of the hidden time with its first event after this moment
      target.returnedAt = now;
      markStepsUnknown(target, now);
      if (location.kind === "web") pushEvent(target, "visible", now);
      if (browserGps) {
        deps.backgroundNotice?.visible();
        noteReturn(target, now);
      }
      // Some browsers end the watch in the background: start() is idempotent and restarts it if needed
      startLocation(target.config);
      refresh({ announce: false });
      void flush();
      return;
    }
    if (!target.hidden) {
      sampleSteps(target);
      target.hidden = true;
      // Every location kind: the pedometer may stop reporting from now on (its total is stale until its next event)
      target.pageHiddenAt = now;
      markStepsUnknown(target, now);
      // The store app records the GPS in a foreground service: in the background the run goes on, nothing to note
      if (location.kind === "web") pushEvent(target, "hidden", now);
      if (browserGps) {
        const status = target.engine.status();
        if (status === "recording") {
          target.hiddenAt = now;
        }
        // An automatic pause cannot end without positions either: the runner who left would not be recorded
        if (status === "recording" || target.engine.pauseKind() === "auto") deps.backgroundNotice?.hidden();
      }
    }
    void flush();
  }

  // -------------------------------------------------------------------------------------------------------------
  // Acquisition bounds
  // -------------------------------------------------------------------------------------------------------------

  const clearHiddenTimer = () => {
    if (hiddenTimer !== null) clock.clearTimeout(hiddenTimer);
    hiddenTimer = null;
    hiddenSince = null;
  };

  const clearAcquisitionTimers = () => {
    if (acquisitionTimer !== null) clock.clearTimeout(acquisitionTimer);
    acquisitionTimer = null;
    acquisitionEndsAt = null;
    clearHiddenTimer();
  };

  /** Ends a GPS acquisition that nobody started (timer or page hidden too long). */
  const expireAcquisition = () => {
    if (phase !== "acquiring" || run || operation) return;
    resetPreparation();
  };

  /** (Re)arms the limit of the acquisition: a new prepare() is a new request of the runner. */
  const armAcquisitionTimer = () => {
    clearAcquisitionTimers();
    acquisitionEndsAt = clock.now() + ACQUISITION_MAX_MS;
    acquisitionTimer = clock.setTimeout(() => {
      acquisitionTimer = null;
      expireAcquisition();
    }, ACQUISITION_MAX_MS);
  };

  function onAcquisitionLifecycle(event: LifecycleEvent) {
    const now = clock.now();
    if (event === "visible") {
      // Timers may not run in a hidden page: check the limits when it comes back
      const hiddenTooLong = hiddenSince !== null && now - hiddenSince >= ACQUISITION_HIDDEN_MAX_MS;
      const expired = acquisitionEndsAt !== null && now >= acquisitionEndsAt;
      if (hiddenTooLong || expired) {
        expireAcquisition();
        return;
      }
      clearHiddenTimer();
      return;
    }
    if (hiddenSince !== null) return;
    hiddenSince = now;
    hiddenTimer = clock.setTimeout(() => {
      hiddenTimer = null;
      expireAcquisition();
    }, ACQUISITION_HIDDEN_MAX_MS);
  }

  // -------------------------------------------------------------------------------------------------------------
  // Run creation
  // -------------------------------------------------------------------------------------------------------------

  const newActiveRun = (header: RunSessionHeader, engine: RunEngine, stored: boolean, nextSeq: number): ActiveRun => ({
    id: header.id,
    ownerId: header.ownerId,
    config: header.config,
    engine,
    initialHeader: header,
    headerStored: stored,
    headerDirty: false,
    nextSeq,
    pending: [],
    finishRequested: false,
    finishStored: false,
    finishAt: null,
    finishing: null,
    holding: null,
    heldFixes: [],
    discarded: false,
    lock: null,
    phases: header.config.mode === "intervals" && header.config.intervals ? expandPlan(header.config.intervals) : [],
    forced: [],
    hidden: false,
    returnedAt: null,
    pageHiddenAt: null,
    hiddenAt: null,
    lastFixAt: null,
    autoPause: createAutoPauseDetector(engineConfig),
    deviceClock: createClockOffsetEstimator(),
    stepsRunning: false,
    stepsState: "off",
    stepTotal: 0,
    stepHistory: [],
    stepSampledAt: null,
    stepSampledTotal: 0,
    stepOrigin: null,
    stepSilent: false,
    stepDataTimer: null,
    announcedLaps: 0,
    goalRatio: 0,
    goalReached: false,
    announcedPhase: null,
  });

  const preStartStepsState = (config: RunConfig): StepsState => {
    if (!config.settings.countSteps) return "off";
    const support = deps.steps?.support();
    if (!support?.supported) return "unavailable";
    return support.needsPermission ? "needs_permission" : "off";
  };

  const validateConfig = (config: RunConfig) => {
    if (!runConfigSchema.safeParse(config).success) throw new RunTrackerError("invalid_config");
  };

  const guardOperation = async <T>(task: () => Promise<T>): Promise<T> => {
    if (operation) throw new RunTrackerError("busy");
    operation = true;
    try {
      return await task();
    } finally {
      operation = false;
    }
  };

  const markStorageFailure = (error: unknown) => {
    const code = error && typeof error === "object" && "code" in error ? (error as { code?: unknown }).code : null;
    storageState = code === "quota" ? "quota" : "error";
  };

  /** Back to idle from a preparation (GPS off, screen free, nothing stored). */
  function resetPreparation() {
    stopLocation();
    screenHeld = false;
    void deps.wakeLock.disable();
    stopAllTimers();
    clearAcquisitionTimers();
    prepared = null;
    preview = null;
    run = null;
    lastSummary = null;
    gpsError = null;
    acquisition = { stableFixes: 0, ready: false };
    preStartSteps = "off";
    phase = "idle";
    refresh();
  }

  /**
   * True when another tab or window of this browser holds the lock of an unfinished run of `ownerId` or of a guest
   * run: it is recording there, and a second recording must not start here. `exceptId`: a run this page holds.
   */
  const recordingElsewhere = async (ownerId: string | null, exceptId: string | null = null): Promise<boolean> => {
    const held = new Set(await deps.locks.held().catch(() => new Set<string>()));
    const live = run && isBusyPhase(phase) ? run.id : null;
    for (const id of [live, exceptId]) if (id) held.delete(id);
    if (held.size === 0) return false;
    try {
      const [own, guest] = await Promise.all([
        repository.findUnfinished(ownerId),
        ownerId === null ? Promise.resolve([] as RunSessionHeader[]) : repository.findUnfinished(null),
      ]);
      return partitionUnfinished([...own, ...guest], held, null).heldElsewhere.length > 0;
    } catch {
      // The local runs cannot be read: a run lock held by another tab is enough to refuse
      return true;
    }
  };

  /**
   * Owner and config of a run started now. The account may have changed since prepare() (sign-out or sign-in in this
   * page while the GPS was acquiring): the run belongs to the current one, and a weight read for another account is
   * never recorded in it (no weight: calories unavailable, never someone else's).
   */
  const ownerForStart = (setup: { config: RunConfig; ownerId: string | null }) => {
    const current = deps.currentOwner?.();
    if (current === undefined || current === setup.ownerId) return setup;
    const config = setup.config.weightKg === null ? setup.config : { ...setup.config, weightKg: null, weightSource: null };
    return { config, ownerId: current };
  };

  // -------------------------------------------------------------------------------------------------------------
  // API
  // -------------------------------------------------------------------------------------------------------------

  const tracker: RunTrackerInstance = {
    getSnapshot: () => snapshot,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async prepare(config, ownerId) {
      if (isBusyPhase(phase)) throw new RunTrackerError("run_active");
      if (operation) throw new RunTrackerError("busy");
      validateConfig(config);
      // Before the GPS starts. A treadmill preparation starts no sensor and is followed at once by start() in the same
      // click (which checks too): no wait here, so that start() stays as close to the user gesture as before
      if (config.mode !== "treadmill" && (await recordingElsewhere(ownerId))) {
        // The other tab or window records: a preparation of this page ends too (no second GPS watch)
        if ((phase === "acquiring" || phase === "preparing") && !operation) resetPreparation();
        throw new RunTrackerError("run_active_elsewhere");
      }
      // The state may have changed during the check
      if (isBusyPhase(phase)) throw new RunTrackerError("run_active");
      if (operation) throw new RunTrackerError("busy");
      const next = cloneConfig(config);
      prepared = { config: next, ownerId };
      run = null;
      lastSummary = null;
      interruption = null;
      screenHeld = false;
      storageState = "ok";
      preStartSteps = preStartStepsState(next);
      // From the acquisition on: a phone that goes to sleep while waiting for the signal stops a browser's GPS
      void (next.settings.keepScreenOn ? deps.wakeLock.enable() : deps.wakeLock.disable());
      if (next.mode === "treadmill") {
        stopLocation();
        clearAcquisitionTimers();
        preview = null;
        gpsError = null;
        acquisition = { stableFixes: 0, ready: false };
        phase = "preparing";
      } else {
        if (phase !== "acquiring" || !preview) {
          preview = createRunEngine(next, { engineConfig });
          previewSeq = 0;
          acquisition = { stableFixes: 0, ready: false };
        }
        phase = "acquiring";
        startLocation(next);
        // Bounded: see ACQUISITION_MAX_MS / ACQUISITION_HIDDEN_MAX_MS
        armAcquisitionTimer();
        if (!stopLifecycle) stopLifecycle = deps.lifecycle.subscribe(onLifecycle);
      }
      startTick();
      refresh();
      if (next.mode !== "treadmill" && gpsError !== "unsupported") {
        const permission = await location.permission();
        if (phase === "acquiring") {
          // Re-enabled in the settings since the last attempt: the error goes away before the first position
          if (permission === "denied") gpsError = "denied";
          else if (permission === "granted" && gpsError === "denied") gpsError = null;
          refresh();
        }
      }
    },

    cancelPreparation() {
      if (isBusyPhase(phase) || operation) return;
      resetPreparation();
    },

    start(options = {}) {
      if (isBusyPhase(phase)) return Promise.reject(new RunTrackerError("run_active"));
      if ((phase !== "acquiring" && phase !== "preparing") || !prepared) return Promise.reject(new RunTrackerError("not_prepared"));
      // Synchronously, inside the user gesture: browsers only allow sound after one
      announcer.unlock();
      return guardOperation(async () => {
        const setup = prepared;
        if (!setup) throw new RunTrackerError("not_prepared");
        const { config, ownerId } = ownerForStart(setup);
        if (await recordingElsewhere(ownerId)) {
          resetPreparation();
          deps.onRunsChanged?.();
          throw new RunTrackerError("run_active_elsewhere");
        }
        if (prepared !== setup) throw new RunTrackerError("not_prepared");
        const id = deps.newId();
        const lock = await deps.locks.acquire(id);
        const now = clock.now();
        const header: RunSessionHeader = {
          id,
          ownerId,
          status: "recording",
          config,
          createdAt: now,
          updatedAt: now,
          summary: null,
          manualDistanceM: null,
          title: null,
          note: null,
          feeling: null,
          revision: 1,
          syncedRevision: 0,
          syncState: "local",
          syncError: null,
          nextSeq: 0,
          lastRecordAt: now,
        };
        const target = newActiveRun(header, createRunEngine(config, { engineConfig }), false, 0);
        target.lock = lock;
        run = target;
        interruption = null;
        clearAcquisitionTimers();
        storageState = "ok";
        writeFailures = 0;
        pushEvent(target, "start", now);
        syncPhase(target);
        startLocation(config);
        startSteps(target, options.motionPermission);
        if (screenWanted(config.settings)) void deps.wakeLock.enable();
        // Started in a visible page (a click): a notice left by an earlier page has nothing to say any more
        if (location.kind === "web") deps.backgroundNotice?.visible();
        startRunTimers();
        refresh();
        if (!persistenceRequested) {
          persistenceRequested = true;
          void repository.requestPersistence().catch(() => false);
        }
        await flush();
        deps.onRunsChanged?.();
      });
    },

    async pause() {
      const target = run;
      if (!target || phase !== "recording" || target.finishRequested || target.holding) return;
      const at = clock.now();
      // The short catch-up of the finish, the pause dated at the tap: Android's total lags (just unlocked), iOS's
      // updates always lag 2 to 3 s (its exact count up to the tap). Nothing to wait for otherwise
      const catchUp = stepCatchUp(target, at);
      if (catchUp) await holdFor(target, catchUp, (answered) => writePause(target, at, !answered));
      else writePause(target, at);
      await flush();
    },

    async resume() {
      const target = run;
      if (!target || phase !== "paused" || target.finishRequested || target.holding) return;
      const at = clock.now();
      pushEvent(target, "resume", at);
      syncPhase(target);
      target.autoPause.reset();
      restartStepReference(target);
      // iOS: its updates lag 2 to 3 s, their total at the tap misses the last steps of the pause (they would be counted
      // after it). The reference is its exact count up to the tap, the run on hold meanwhile like a pause. A fresh
      // total is asked (null): nothing to wait for on Android, whose stale total waits for a fresh one (sampleSteps)
      const catchUp = stepCatchUp(target, at, null);
      if (catchUp) await holdFor(target, catchUp, (answered) => writeResumeReference(target, at, answered));
      else sampleSteps(target);
      refresh();
      await flush();
    },

    async lap() {
      const target = run;
      if (!target || !isOpen(phase) || target.finishRequested || target.holding) return;
      pushEvent(target, "lap", clock.now());
      refresh({ announce: true });
      await flush();
    },

    async nextPhase() {
      const target = run;
      if (!target || !isOpen(phase) || target.finishRequested || target.holding || target.phases.length === 0) return;
      const now = clock.now();
      const progress = intervalProgress(target.phases, target.engine.track(), planPosition(target.engine.summary(now)), target.forced);
      if (progress.done) return;
      pushEvent(target, "phase", now, { phaseIndex: progress.phaseIndex + 1 });
      refresh({ announce: true });
      await flush();
    },

    async finish() {
      const target = run;
      if (!target) throw new RunTrackerError("not_prepared");
      if (phase === "finished") return target.id;
      if (!isBusyPhase(phase)) throw new RunTrackerError("not_prepared");
      // A pause (or a resume) waiting for the pedometer is written first (dated at its tap, before this one)
      if (target.holding) await target.holding;
      if (run !== target || target.discarded) throw new RunTrackerError("not_prepared");
      if (!target.finishRequested && !target.finishing) {
        const at = clock.now();
        const catchUp = stepCatchUp(target, at, stepsStaleSince(target), finishAutoPaused(target));
        if (!catchUp) {
          writeFinish(target, at);
        } else {
          // Ending already: no position, control or announcement while the pedometer's last total comes
          stopLocation();
          phase = "finishing";
          refresh();
          target.finishing = catchUp.then((answered) => {
            if (run !== target || target.discarded) return false;
            writeFinish(target, at, !answered);
            return true;
          });
        }
      }
      if (target.finishing && !(await target.finishing)) throw new RunTrackerError("not_prepared");
      const stored = await flush();
      if (!stored && !target.finishStored) {
        throw new RunTrackerError("storage", "The end of the run could not be saved yet; it is retried");
      }
      return target.id;
    },

    restore(sessionId, options = {}) {
      if (run && run.id === sessionId && isBusyPhase(phase)) return Promise.resolve();
      if (isBusyPhase(phase)) return Promise.reject(new RunTrackerError("run_active"));
      // Synchronously, inside the user gesture ("Reprendre"), exactly like start(): iOS only allows sound after one
      announcer.unlock();
      return guardOperation(async () => {
        const lock = await deps.locks.acquire(sessionId);
        if (!lock) throw new RunTrackerError("run_active_elsewhere");
        let adopted = false;
        try {
          const header = await repository.getSession(sessionId);
          if (!header) throw new RunTrackerError("not_found");
          if (header.status === "finished") throw new RunTrackerError("already_finished");
          // Another run of this owner records in another tab: one recording per browser
          if (await recordingElsewhere(header.ownerId, sessionId)) throw new RunTrackerError("run_active_elsewhere");
          const records = orderRecords(await repository.getRecords(sessionId));
          const engine = createRunEngine(header.config, { engineConfig, manualDistanceM: header.manualDistanceM });
          const maxSeq = records.reduce((max, record) => Math.max(max, record.seq), -1);
          const target = newActiveRun(header, engine, true, Math.max(header.nextSeq, maxSeq + 1));
          for (const record of records) applyRecord(target, record);
          const status = engine.status();
          if (status === "preparing") throw new RunTrackerError("not_started");
          if (status === "finished") {
            // The finish is in the log already: only the header was behind
            await repository.updateSession(sessionId, {
              status: "finished",
              summary: engine.summary(engine.lastRecordAt() ?? header.lastRecordAt),
            });
            deps.onFinished?.(sessionId, header.ownerId);
            deps.onRunsChanged?.();
            throw new RunTrackerError("already_finished");
          }

          const now = clock.now();
          const lastSeenAt = engine.lastRecordAt() ?? header.lastRecordAt;
          stopLocation();
          clearAcquisitionTimers();
          target.lock = lock;
          adopted = true;
          run = target;
          interruption = null;
          prepared = { config: header.config, ownerId: header.ownerId };
          preview = null;
          lastSummary = null;
          storageState = "ok";
          writeFailures = 0;
          gpsError = null;
          pushEvent(target, "restore", now, { lastSeenAt });
          silenceAnnouncements(target, now);
          syncPhase(target);
          startLocation(header.config);
          startSteps(target, options.motionPermission);
          if (screenWanted(header.config.settings)) void deps.wakeLock.enable();
          // Restored in a visible page (a click): the notice of the page that lost the run (tab discarded) is closed
          if (location.kind === "web") deps.backgroundNotice?.visible();
          startRunTimers();
          refresh();
          await flush();
          deps.onRunsChanged?.();
        } finally {
          if (!adopted) lock.release();
        }
      });
    },

    finishRecovered(sessionId) {
      if (run && run.id === sessionId && isBusyPhase(phase)) return tracker.finish().then(() => undefined);
      return guardOperation(async () => {
        const lock = await deps.locks.acquire(sessionId);
        if (!lock) throw new RunTrackerError("run_active_elsewhere");
        // A run of an earlier page: its GPS may still be on (reload during the run)
        stopLeftoverLocation();
        // Ended from a visible page (a click): the notice of the page that lost the run (tab discarded) is closed
        if (location.kind === "web") deps.backgroundNotice?.visible();
        try {
          const header = await repository.getSession(sessionId);
          if (!header) throw new RunTrackerError("not_found");
          if (header.status === "finished") return;
          const records = orderRecords(await repository.getRecords(sessionId));
          const engine = createRunEngine(header.config, { engineConfig, manualDistanceM: header.manualDistanceM });
          for (const record of records) engine.apply(record);
          const status = engine.status();
          if (status === "preparing") {
            // The start itself was never stored: there is nothing to keep
            await repository.deleteSession(sessionId);
          } else if (status === "finished") {
            await repository.updateSession(sessionId, {
              status: "finished",
              summary: engine.summary(engine.lastRecordAt() ?? header.lastRecordAt),
            });
            deps.onFinished?.(sessionId, header.ownerId);
          } else {
            const at = engine.lastRecordAt() ?? header.lastRecordAt;
            const maxSeq = records.reduce((max, record) => Math.max(max, record.seq), -1);
            const finishEvent: RunEventRecord = {
              kind: "event",
              seq: Math.max(header.nextSeq, maxSeq + 1),
              type: "finish",
              at,
              data: { recovered: true },
            };
            engine.apply(finishEvent);
            await repository.appendRecords(sessionId, [finishEvent], {
              status: "finished",
              summary: engine.summary(at),
              updatedAt: clock.now(),
              lastRecordAt: at,
            });
            deps.onFinished?.(sessionId, header.ownerId);
          }
          deps.onRunsChanged?.();
        } finally {
          lock.release();
        }
      });
    },

    discard(sessionId) {
      return guardOperation(async () => {
        const own = run && run.id === sessionId && phase !== "finished" ? run : null;
        let lock: RunSessionLock | null = null;
        if (own) {
          own.discarded = true;
          stopSensors(own);
          stopAllTimers();
          if (retryTimer !== null) clock.clearTimeout(retryTimer);
          retryTimer = null;
          lock = own.lock;
          own.lock = null;
          run = null;
          prepared = null;
          lastSummary = null;
          interruption = null;
          storageState = "ok";
          phase = "idle";
          refresh();
        } else {
          lock = await deps.locks.acquire(sessionId);
          if (!lock) throw new RunTrackerError("run_active_elsewhere");
          // A run of an earlier page: its GPS may still be on (reload during the run)
          stopLeftoverLocation();
        }
        // Deleted from a visible page (a click): a notice about this run, of this page or an earlier one, is closed
        if (location.kind === "web") deps.backgroundNotice?.visible();
        try {
          const header = await repository.getSession(sessionId);
          if (header?.status === "finished") throw new RunTrackerError("already_finished");
          await repository.deleteSession(sessionId);
          deps.onRunsChanged?.();
        } catch (error) {
          if (error instanceof RunTrackerError) throw error;
          markStorageFailure(error);
          throw new RunTrackerError("storage", "The run could not be deleted", { cause: error });
        } finally {
          lock?.release();
        }
      });
    },

    track() {
      return run ? run.engine.track() : EMPTY_TRACK;
    },

    updateSettings(patch) {
      const target = run && isBusyPhase(phase) ? run : null;
      if (target) {
        const settings: RunSettings = { ...target.config.settings };
        let changed = false;
        for (const key of LIVE_SETTINGS) {
          const value = patch[key];
          // Never on in a mode where it cannot run (interval session): the stored setting stays truthful
          if (key === "autoPause" && value && !autoPauseAvailable(target.config.mode)) continue;
          if (typeof value === "boolean" && settings[key] !== value) {
            settings[key] = value;
            changed = true;
          }
        }
        if (!changed) return;
        const previous = target.config.settings;
        target.config = { ...target.config, settings };
        target.headerDirty = true;
        if (previous.keepScreenOn !== settings.keepScreenOn && !target.finishRequested) {
          void (screenWanted(settings) ? deps.wakeLock.enable() : deps.wakeLock.disable());
        }
        if (previous.autoPause !== settings.autoPause) target.autoPause.reset();
        if (!settings.voice) announcer.cancel();
        refresh();
        return;
      }
      if (!prepared) return;
      const previousScreen = prepared.config.settings.keepScreenOn;
      const settings = { ...prepared.config.settings, ...patch };
      const config = { ...prepared.config, settings };
      if (!runConfigSchema.safeParse(config).success) return;
      prepared = { ...prepared, config };
      preStartSteps = preStartStepsState(config);
      if ((phase === "acquiring" || phase === "preparing") && previousScreen !== settings.keepScreenOn) {
        void (settings.keepScreenOn ? deps.wakeLock.enable() : deps.wakeLock.disable());
      }
      refresh();
    },

    setAnnouncementFormatter(next) {
      formatter = next;
    },

    dismissInterruption() {
      if (!interruption) return;
      interruption = null;
      refresh();
    },

    holdScreen(on) {
      const target = run && isOpen(phase) && !run.finishRequested ? run : null;
      if (!target) {
        screenHeld = false;
        return;
      }
      if (!on && !screenHeld) return;
      screenHeld = on;
      // Locked: asked even when already wanted (a lock refused earlier may be granted in this gesture). Unlocked: the
      // setting decides again
      if (on) void deps.wakeLock.enable();
      else if (!target.config.settings.keepScreenOn) void deps.wakeLock.disable();
      refresh();
    },

    flush,

    dispose() {
      stopAllTimers();
      clearAcquisitionTimers();
      stopWakeLockListener();
      if (retryTimer !== null) clock.clearTimeout(retryTimer);
      retryTimer = null;
      if (run) {
        if (run.stepDataTimer !== null) clock.clearTimeout(run.stepDataTimer);
        run.discarded = true;
        if (run.stepsRunning) deps.steps?.stop();
        run.lock?.release();
      }
      stopLocation();
      listeners.clear();
    },
  };

  // No run is recording or getting ready in this page yet: GPS updates still running were left by an earlier page
  stopLeftoverLocation();

  return tracker;
}

// ---------------------------------------------------------------------------------------------------------------
// Browser wiring
// ---------------------------------------------------------------------------------------------------------------

const browserClock: TrackerClock = {
  now: () => Date.now(),
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

const documentLifecycle: TrackerLifecycle = {
  subscribe(listener) {
    if (typeof document === "undefined" || typeof window === "undefined") return () => undefined;
    const onVisibility = () => listener(document.visibilityState === "hidden" ? "hidden" : "visible");
    const onPageHide = () => listener("pagehide");
    document.addEventListener("visibilitychange", onVisibility);
    // "freeze": Chrome may freeze a background page without a pagehide
    document.addEventListener("freeze", onPageHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("freeze", onPageHide);
      window.removeEventListener("pagehide", onPageHide);
    };
  },
};

/** UUID v4; crypto.getRandomValues fallback for browsers without randomUUID (Safari < 15.4). */
export function newRunId(): string {
  const cryptoApi = typeof crypto === "undefined" ? undefined : crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  if (cryptoApi && typeof cryptoApi.getRandomValues === "function") cryptoApi.getRandomValues(bytes);
  else throw new Error("No secure random source for the run id");
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const GLOBAL_KEY = "__sahafitRunTracker";

/** Account the page resolves (RunBackgroundServices, useRunningOwner); kept next to the tracker (see getRunTracker). */
const OWNER_KEY = "__sahafitRunOwner";
const ownerHolder = () => globalThis as typeof globalThis & { [OWNER_KEY]?: string | null };

/** Called by RunBackgroundServices whenever the resolved owner changes (undefined: unknown): start() uses it. */
export function setRunTrackerOwner(ownerId: string | null | undefined): void {
  ownerHolder()[OWNER_KEY] = ownerId;
}

/** The page's tracker. Kept on globalThis so that a hot reload in development never creates a second GPS watch. */
export function getRunTracker(): RunTracker {
  const holder = globalThis as typeof globalThis & { [GLOBAL_KEY]?: RunTrackerInstance };
  let tracker = holder[GLOBAL_KEY];
  if (!tracker) {
    tracker = createRunTracker({
      repository: getRunRepository(),
      location: getLocationProvider(),
      steps: getStepProvider(),
      wakeLock: createWakeLock(),
      announcer: createAnnouncer(),
      backgroundNotice: createBrowserInterruptionNotice(),
      locks: getRunSessionLocks(),
      clock: browserClock,
      lifecycle: documentLifecycle,
      newId: newRunId,
      onFinished: (sessionId, ownerId) => {
        if (ownerId) void queueRunUpload(sessionId).finally(() => requestRunSync());
      },
      onRunsChanged: () => {
        notifyRunDataChanged();
        // The other tabs update their "run recording elsewhere" state
        broadcastRunsChanged();
      },
      currentOwner: () => ownerHolder()[OWNER_KEY],
    });
    holder[GLOBAL_KEY] = tracker;
  }
  return tracker;
}
