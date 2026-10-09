/**
 * The HIIT session of the page: a module singleton (getHiitController) with its zustand store (useHiitStore), so the
 * timer keeps running when the user navigates inside the app, and the UI only renders what the store holds.
 *
 * Time:
 * - Every position is recomputed from wall-clock timestamps (model/session.ts); the 250 ms tick only reads the clock,
 *   fires the cues crossed since the previous tick (model/cues.ts, no burst after a hidden page) and publishes `now`.
 *   A throttled or frozen page gets fewer ticks, never a stretched interval.
 * - The run is saved to localStorage on every action, and a heartbeat every 5 s and whenever the page is hidden,
 *   frozen or unloaded. After a reload, restore() pauses a running run at its last heartbeat: time after it is never
 *   counted (model/session.ts recoverRun).
 * Cues:
 * - Beeps are scheduled ahead on the audio clock (hiit-audio.ts) for the next LOOKAHEAD_MS, keyed by cue, cancelled on
 *   pause, seek and finish. Voice and vibration fire on the tick (best effort, main thread).
 * - Spoken texts come from the UI through setCueFormatter (i18n stays out of the service).
 * Finish (tap, "next" past the last interval, automatic end, or a finished run found at restore):
 * - the finished run is written first, then the workout session is saved once (buildWorkoutSession →
 *   workoutSessionLocal.add; never twice, even across reloads), the summary goes to the HIIT history, the active key is
 *   cleared (kept when the save failed, so the next restore() retries it), and "finished" / "saved" events are emitted.
 * - A run already completed (its HIIT history entry is saved), here or in another tab, is never saved again: a stale
 *   copy can neither add a partial workout nor rewrite the history entry.
 * Tabs and windows (hiit-run-lock.ts):
 * - The page that runs a session holds a Web Lock on its id until the finish or the discard. restore() takes a stored
 *   running or paused session back only once that lock is granted; while another tab holds it, the store reports
 *   `elsewhere` and this page neither pauses, rewrites, resumes, finishes nor starts a session. The window "storage"
 *   event keeps `elsewhere` current, and drops a copy another tab moved on from (only possible without Web Locks).
 *   A visible page, and recheck() ("Check again"), look again once that tab may be gone. start() never overwrites a
 *   live session stored by another tab, and a live copy of a session already completed is never taken back.
 * Feeling after the sync: when the local copy of the session is gone (uploaded and removed by the sync, or deleted by the
 * user), it is never rebuilt (a deleted workout would come back); the feeling is marked pending in the HIIT history and
 * sent by the remote rater the UI installs (update only on the server).
 * Browser gestures: start(), resume() and unlockAudio() unlock audio, speech and the wake lock synchronously, before
 * anything that could wait; call them directly from the click handler.
 */
import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";

import { buildWorkoutSession } from "../model/workout-session";
import { summarizeRun } from "../model/summary";
import { isStartable } from "../model/settings";
import {
  finishRun,
  heartbeat,
  pauseRun,
  planPosition,
  rateRun,
  rawPlanPosition,
  recoverRun,
  resumeRun,
  seekRun,
  startRun,
  tickRun,
} from "../model/session";
import { nextTargetMs, previousTargetMs } from "../model/position";
import { compilePlan } from "../model/plan";
import { cueSchedule, INITIAL_CUE_MARKER, nextCues, silentMarker } from "../model/cues";
import { getHiitStorage, HIIT_ACTIVE_KEY, sanitizeCalories } from "./hiit-storage";
import { getHiitRunLocks } from "./hiit-run-lock";
import { createHiitEvents } from "./hiit-events";
import { createHiitAudio } from "./hiit-audio";

import type { StoreApi } from "zustand/vanilla";
import type { WakeLockController, WakeLockState } from "@/features/running/service/wake-lock";
import type { HiitWorkoutSession } from "../model/workout-session";
import type {
  CompiledPlan,
  HiitCalorieEstimate,
  HiitCatalogEntry,
  HiitFormat,
  HiitRun,
  HiitSettings,
  HiitSummary,
  PlanInterval,
} from "../model/types";
import type { Cue, CueMarker } from "../model/cues";
import type { HiitHistoryEntry, HiitSaveStatus, HiitStorage } from "./hiit-storage";
import type { HiitRunLock, HiitRunLocks } from "./hiit-run-lock";
import type { HiitEvent } from "./hiit-events";
import type { HiitAudio, HiitAudioState, HiitTone } from "./hiit-audio";

import { workoutSessionLocal } from "@/shared/lib/workout-session/workout-session.local";
import { createWakeLock } from "@/features/running/service/wake-lock";

// ---------------------------------------------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------------------------------------------

/** UI refresh and cue check period while running. */
export const TICK_MS = 250;
/** Heartbeat period: at most this much effort can be lost when the page is killed without a pagehide. */
export const HEARTBEAT_MS = 5000;
/**
 * How far ahead beeps are scheduled on the audio clock. Chrome may run the timers of a hidden page only once per minute;
 * with 90 s scheduled ahead, the beeps keep sounding on time meanwhile (Android keeps a running AudioContext).
 */
export const LOOKAHEAD_MS = 90_000;

/** What the spoken cues are about; the UI turns it into a localized text (or null for no speech). */
export type HiitSpokenEvent =
  | {
      kind: "phase";
      /** The interval that just started. */
      interval: PlanInterval;
      /** The interval after it (null for the last one): "Repos. Ensuite : <nextMove>", "Dernier tour" when next.lastWork. */
      next: PlanInterval | null;
      plan: CompiledPlan;
      settings: HiitSettings;
      catalog: Record<string, HiitCatalogEntry>;
    }
  | {
      kind: "finished";
      /** True when the user ended before the plan end (finish tap, "next" on the last interval). */
      early: boolean;
      plan: CompiledPlan;
      settings: HiitSettings;
    };

/** Localized spoken text of a cue, in the page language; null speaks nothing (the beep and vibration remain). */
export type HiitCueFormatter = (event: HiitSpokenEvent) => string | null;

/** Calories of a finished run (model/calories.ts with the profile weight); null when not estimated. Never a default weight. */
export type HiitCalorieEstimator = (summary: HiitSummary, run: HiitRun) => HiitCalorieEstimate | null;

/**
 * What the server answered to a feeling sent for a session whose local copy is gone:
 * - ok: stored on the server copy;
 * - not_found: no such session for this account (deleted by the user, or saved by another account): kept local only;
 * - failed: not sent (offline, server error): sent again later.
 */
export type HiitRemoteRatingOutcome = "ok" | "not_found" | "failed";

/** Sends a feeling (null clears it) to the server copy of a session, update only: it never creates a session. */
export type HiitRemoteRater = (sessionId: string, rating: number | null) => Promise<HiitRemoteRatingOutcome>;

/** A session of this browser running or paused in another tab or window (that page holds its lock). */
export interface HiitElsewhere {
  id: string;
  format: HiitFormat;
  /** Wall ms of its Start tap. */
  startedAt: number;
}

export interface HiitState {
  /** The session of this page: running, paused (after a pause or a restore) or finished (summary); null otherwise. */
  run: HiitRun | null;
  /** Plan compiled from run.settings (same object for the whole run). */
  plan: CompiledPlan | null;
  /** Wall ms of the last update: position = planPosition(run, plan, now). */
  now: number;
  /** The run was read back after a reload or a killed page and not resumed yet: show the recovery card. */
  recovered: boolean;
  /** HIIT history entry of the run finished in this page (summary, save status); null before a finish. */
  result: HiitHistoryEntry | null;
  wakeLock: WakeLockState;
  audio: HiitAudioState;
  /** The last write of the run to localStorage failed: a reload could not recover it (private browsing, storage full). */
  persistFailed: boolean;
  /**
   * The stored session runs in another tab or window: show it as such, with no resume, finish or discard, and no start
   * (start() throws "run_active"). Cleared when that session ends there, or when this page can take it back.
   */
  elsewhere: HiitElsewhere | null;
  /**
   * restore() is asking whether another tab holds the stored session (a few ms after the page load): show neither the
   * setup nor the session yet (`elsewhere`, when set, still applies).
   */
  restoring: boolean;
}

export type HiitControllerErrorCode = "run_active" | "not_startable";

export class HiitControllerError extends Error {
  readonly code: HiitControllerErrorCode;

  constructor(code: HiitControllerErrorCode) {
    super(code);
    this.name = "HiitControllerError";
    this.code = code;
  }
}

export interface HiitController {
  readonly store: StoreApi<HiitState>;
  /**
   * Starts a session. Call it directly from the Start tap: audio, speech and the wake lock are unlocked synchronously,
   * and the first cue is spoken inside the gesture. `catalog` is the snapshot of the moves (exercise id, fr/en names).
   * Throws HiitControllerError("run_active") while a session is running or paused (here, or in another tab, or while
   * restore() checks the stored one), ("not_startable") without a move.
   */
  start(settings: HiitSettings, catalog: Record<string, HiitCatalogEntry>): HiitRun;
  pause(): void;
  /** Call it from the tap (also the "Reprendre" of the recovery card): it unlocks audio and the wake lock again. */
  resume(): void;
  /** Start of the next interval; from the last one, finishes the session (the skipped time is not counted). */
  next(): void;
  /** Restarts the current interval when more than 2 s in, otherwise goes back to the previous one. */
  previous(): void;
  /** Ends the session now (a paused one at its pause) and auto-saves it. Idempotent: returns the same entry again. */
  finish(): HiitHistoryEntry | null;
  /**
   * A running or paused session is abandoned without saving (the UI confirms first). A finished one is only closed
   * ("Nouvelle séance"): what was saved stays saved.
   */
  discard(): void;
  /**
   * Feeling 1–5 (null clears it) of the finished run of the page, or of the history entry `sessionId`. Updates the HIIT
   * history and the local workout session (marked "completed" again, then "saved" is emitted so the UI syncs). When the
   * local copy is gone (the sync uploaded and removed it, or the user deleted the session) it is never saved again: the
   * feeling is marked pending and sent by the remote rater (setRemoteRater). False when there is nothing to rate or the
   * write failed.
   */
  setRating(rating: number | null, sessionId?: string): boolean;
  /**
   * The server update used for pending feelings (null while signed out or offline). Setting one sends the pending
   * feelings; restore() and every new pending feeling send them again. A "failed" answer keeps them pending.
   */
  setRemoteRater(rater: HiitRemoteRater | null): void;
  /**
   * The workout session was deleted from the history (profile): its HIIT history entry goes too, and the page no longer
   * offers its summary, so nothing can bring it back.
   */
  forgetSession(sessionId: string): void;
  /**
   * On page load (the HIIT screen, and the app-wide mini bar): retries saves that failed and brings back the stored
   * session. A finished one is completed at once and returned. A running or paused one is taken back (paused at its last
   * heartbeat, `recovered`) only once its lock is granted, a few ms later, and null is returned meanwhile (`restoring`);
   * when another tab holds it, the store reports `elsewhere` instead and the stored copy is left untouched. Idempotent.
   */
  restore(): HiitRun | null;
  /**
   * Asks again whether the stored session still runs in another tab (the "Check again" button of the elsewhere card):
   * taken back when that tab is gone, since its lock went with it. Does nothing while this page runs a session.
   */
  recheck(): void;
  /** Cue toggles during the session; also remembered in the stored settings for the next session. */
  setCuePrefs(sound: boolean, voice: boolean, vibration: boolean): void;
  /** From a tap on "turn sound back on" when the store says audio "blocked". */
  unlockAudio(): void;
  setCueFormatter(formatter: HiitCueFormatter | null): void;
  /** Used at the finish to store the calories in the HIIT history (never the weight). */
  setCalorieEstimator(estimator: HiitCalorieEstimator | null): void;
  /** Records calories computed later (the profile weight arrived after the finish). */
  recordCalories(sessionId: string, estimate: HiitCalorieEstimate): boolean;
  subscribe(listener: (event: HiitEvent) => void): () => void;
  /** HIIT history, newest first. */
  history(): HiitHistoryEntry[];
  historyEntry(id: string): HiitHistoryEntry | null;
}

// ---------------------------------------------------------------------------------------------------------------
// Dependencies (injected; the browser ones are wired in getHiitController)
// ---------------------------------------------------------------------------------------------------------------

export interface HiitClock {
  now(): number;
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export type HiitLifecycleEvent = "hidden" | "visible" | "pagehide";

export interface HiitLifecycle {
  subscribe(listener: (event: HiitLifecycleEvent) => void): () => void;
}

/** Where finished sessions are saved (the local workout history, synced from there by the UI). */
export interface HiitSessionSink {
  has(id: string): boolean;
  /** True when the session was written. */
  add(session: HiitWorkoutSession): boolean;
  /** Applies the patch to a stored session; true when it is stored with it. */
  update(id: string, patch: { rating: number | null; status: "completed" }): boolean;
}

/** Writes of the stored session by another tab or window of this browser (the window "storage" event of the active key). */
export interface HiitActiveChanges {
  subscribe(listener: () => void): () => void;
}

export interface HiitControllerDeps {
  clock: HiitClock;
  lifecycle: HiitLifecycle;
  storage: HiitStorage;
  audio: HiitAudio;
  /** One wake lock controller per session (created at start or at the first resume after a restore). */
  createWakeLock(): WakeLockController;
  sessions: HiitSessionSink;
  /** One owner per session across tabs (hiit-run-lock.ts). */
  locks: HiitRunLocks;
  activeChanges: HiitActiveChanges;
  newId(): string;
  store?: StoreApi<HiitState>;
}

// ---------------------------------------------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------------------------------------------

const initialState = (now: number): HiitState => ({
  run: null,
  plan: null,
  now,
  recovered: false,
  result: null,
  wakeLock: "inactive",
  audio: "idle",
  persistFailed: false,
  elsewhere: null,
  restoring: false,
});

/** Granted when the lock manager fails: the same as a browser without Web Locks (no cross-tab protection). */
const UNGUARDED_LOCK: HiitRunLock = { release: () => undefined };

/** The beep of a cue; the prepare countdown starts with the tap itself, so it has none. */
function toneFor(cue: Cue): HiitTone | null {
  if (cue.type === "countdown") return "pip";
  if (cue.type === "finished") return "finish";
  if (cue.interval.kind === "work") return "work";
  return cue.interval.kind === "prepare" ? null : "rest";
}

const WORK_VIBRATION = [250];
const CHANGE_VIBRATION = [120, 80, 120];
const FINISH_VIBRATION = [300, 120, 300];

function vibrationFor(cue: Cue): number[] | null {
  if (cue.type === "countdown") return null;
  if (cue.type === "finished") return FINISH_VIBRATION;
  if (cue.interval.kind === "work") return WORK_VIBRATION;
  return cue.interval.kind === "prepare" ? null : CHANGE_VIBRATION;
}

/** A run rebuilt from a history entry: what buildWorkoutSession reads (id, times, catalog, rating), nothing invented. */
function runFromEntry(entry: HiitHistoryEntry): HiitRun {
  return {
    v: 1,
    id: entry.id,
    settings: entry.settings,
    catalog: entry.catalog,
    status: "finished",
    startedAt: entry.startedAt,
    endedAt: entry.finishedAt,
    lived: [],
    segmentFrom: 0,
    clock: { accumulatedMs: 0, runningSince: null },
    lastAliveAt: entry.finishedAt,
    rating: entry.rating,
  };
}

const validRating = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5 ? value : null;

export function createHiitController(deps: HiitControllerDeps): HiitController {
  const { clock, lifecycle, storage, audio, sessions, locks } = deps;
  const store = deps.store ?? createStore<HiitState>(() => initialState(clock.now()));
  const events = createHiitEvents();

  let run: HiitRun | null = null;
  let plan: CompiledPlan | null = null;
  let cuePrev: { planMs: number; marker: CueMarker } = { planMs: 0, marker: INITIAL_CUE_MARKER };
  /** Incremented at every start and seek: part of the beep keys, since a seek back re-lives the same cues. */
  let epoch = 0;
  let tickHandle: unknown = null;
  let lastHeartbeatAt = 0;
  let stopLifecycle: (() => void) | null = null;
  let wakeLock: WakeLockController | null = null;
  let stopWakeLockListener: (() => void) | null = null;
  let formatter: HiitCueFormatter | null = null;
  let estimator: HiitCalorieEstimator | null = null;
  let result: HiitHistoryEntry | null = null;
  /** Id of the run whose completion ran (or is running): the finish procedure never runs twice for a run. */
  let completedId: string | null = null;
  let recovered = false;
  let persistFailed = false;
  /** Lock of the run this page owns (started here, or taken back by restore()); released at the finish and the discard. */
  let runLock: HiitRunLock | null = null;
  /** Id of the stored run whose lock restore() is asking for. */
  let checkingId: string | null = null;
  let elsewhere: HiitElsewhere | null = null;
  let remoteRater: HiitRemoteRater | null = null;
  /** Pending feelings being sent (one request per session at a time). */
  const ratingsInFlight = new Set<string>();

  audio.subscribe((state) => store.setState({ audio: state }));
  store.setState({ audio: audio.state() });

  const publish = (now: number) => {
    store.setState({ run, plan, now, recovered, result, persistFailed, elsewhere, restoring: checkingId !== null });
  };

  // Read through a function: TypeScript keeps narrowings of `run` across calls that replace it (step, complete)
  const currentRun = (): HiitRun | null => run;

  const persist = () => {
    if (!run) return;
    persistFailed = !storage.writeActive(run);
  };

  /** Writes the run, unless the active key holds the session another tab stored meanwhile: never overwritten from here. */
  const persistOverOwn = () => {
    if (!run) return;
    const stored = storage.readActive();
    if (!stored || stored.id === run.id) persist();
  };

  /** Clears the active key only when it holds this run: never the session another tab stored meanwhile. */
  const clearActiveOf = (id: string) => {
    const stored = storage.readActive();
    if (!stored || stored.id === id) storage.clearActive();
  };

  const releaseRunLock = () => {
    const held = runLock;
    runLock = null;
    try {
      held?.release();
    } catch {
      // ignore: the lock goes away with the page anyway
    }
  };

  const requestLock = (id: string): Promise<HiitRunLock | null> => {
    try {
      return locks.acquire(id).catch(() => UNGUARDED_LOCK);
    } catch {
      return Promise.resolve(UNGUARDED_LOCK);
    }
  };

  /** The lock of a run started here. Requested inside start(), before the run is stored: no other tab can get it first. */
  const claimRunLock = (id: string) => {
    releaseRunLock();
    void requestLock(id).then((granted) => {
      if (run?.id === id && completedId !== id && !runLock) runLock = granted;
      else granted?.release();
    });
  };

  // -------------------------------------------------------------------------------------------------------------
  // Timers and page lifecycle
  // -------------------------------------------------------------------------------------------------------------

  const stopLoop = () => {
    if (tickHandle !== null) clock.clearTimeout(tickHandle);
    tickHandle = null;
  };

  const loop = () => {
    tickHandle = null;
    tick();
    if (run?.status === "running" && tickHandle === null) tickHandle = clock.setTimeout(loop, TICK_MS);
  };

  const startLoop = () => {
    if (tickHandle === null) tickHandle = clock.setTimeout(loop, TICK_MS);
  };

  const unsubscribeLifecycle = () => {
    stopLifecycle?.();
    stopLifecycle = null;
  };

  const subscribeLifecycle = () => {
    if (!stopLifecycle) stopLifecycle = lifecycle.subscribe(onLifecycle);
  };

  function onLifecycle(event: HiitLifecycleEvent) {
    if (!run || !plan || run.status === "finished") return;
    const now = clock.now();
    try {
      if (event === "visible") {
        // The audio clock may have stopped while hidden (iOS): the pending beeps are rescheduled from the wall clock
        audio.resume();
        if (audio.outOfSync(now)) audio.cancelScheduled();
        // Cues crossed while hidden are consumed silently (grace window), then the ahead schedule is rebuilt
        step(now);
      } else if (run.status === "running") {
        // Hidden, frozen or unloaded: record that the app was alive now, so a kill in the background loses nothing
        step(now);
        const live = currentRun();
        if (live?.status === "running") {
          run = heartbeat(live, now);
          lastHeartbeatAt = now;
          persist();
        }
      }
    } catch {
      // never let a lifecycle event break the session
    }
    publish(now);
  }

  // -------------------------------------------------------------------------------------------------------------
  // Wake lock
  // -------------------------------------------------------------------------------------------------------------

  const ensureWakeLock = () => {
    try {
      let lock = wakeLock;
      if (!lock) {
        lock = deps.createWakeLock();
        wakeLock = lock;
        stopWakeLockListener = lock.subscribe((state) => {
          if (wakeLock === lock) store.setState({ wakeLock: state });
        });
      }
      const current = lock;
      // Requested synchronously inside the tap (enable() calls the browser before its first await)
      void current.enable().then(
        (state) => {
          if (wakeLock === current) store.setState({ wakeLock: state });
        },
        () => undefined,
      );
      store.setState({ wakeLock: current.state() });
    } catch {
      // No wake lock: the web notice already asks to keep the screen on
    }
  };

  const releaseWakeLock = () => {
    const lock = wakeLock;
    wakeLock = null;
    stopWakeLockListener?.();
    stopWakeLockListener = null;
    if (lock) {
      try {
        void lock.disable().catch(() => undefined);
      } catch {
        // ignore
      }
    }
    store.setState({ wakeLock: "inactive" });
  };

  // -------------------------------------------------------------------------------------------------------------
  // Cues
  // -------------------------------------------------------------------------------------------------------------

  const cueKey = (target: HiitRun, cue: Cue) => `${target.id}:${epoch}:${cue.type}:${cue.atMs}`;

  const spokenText = (event: HiitSpokenEvent): string | null => {
    if (!formatter) return null;
    try {
      const text = formatter(event);
      return typeof text === "string" && text.trim() !== "" ? text : null;
    } catch {
      return null;
    }
  };

  /** Fires fresh cues: beeps not already scheduled, one vibration and one utterance at most (the latest phase wins). */
  const fireCues = (target: HiitRun, targetPlan: CompiledPlan, cues: readonly Cue[], early = false) => {
    if (cues.length === 0) return;
    const prefs = target.settings;
    let text: string | null = null;
    let pattern: number[] | null = null;
    for (const cue of cues) {
      const tone = toneFor(cue);
      // No-op when the beep was scheduled ahead on the audio clock (same key)
      if (prefs.sound && tone) audio.play(cueKey(target, cue), tone);
      if (cue.type === "countdown") continue;
      pattern = vibrationFor(cue) ?? pattern;
      if (cue.type === "phase") {
        events.emit({ type: "phase", index: cue.index, interval: cue.interval });
        text =
          spokenText({
            kind: "phase",
            interval: cue.interval,
            next: targetPlan.intervals[cue.index + 1] ?? null,
            plan: targetPlan,
            settings: target.settings,
            catalog: target.catalog,
          }) ?? text;
      } else {
        text = spokenText({ kind: "finished", early, plan: targetPlan, settings: target.settings }) ?? text;
      }
    }
    if (prefs.vibration && pattern) audio.vibrate(pattern);
    // With the beeps off, a cue the engine fails to say still makes a sound (the announcer's beep)
    if (prefs.voice && text) audio.speak(text, { fallbackBeep: !prefs.sound });
  };

  /** Schedules the beeps of the next LOOKAHEAD_MS on the audio clock (each key once). */
  const scheduleAhead = (now: number) => {
    if (!run || !plan || run.status !== "running" || !run.settings.sound) return;
    if (audio.outOfSync(now)) audio.cancelScheduled();
    if (audio.state() !== "running") return;
    const position = rawPlanPosition(run, now);
    const schedule = cueSchedule(plan);
    for (let i = silentMarker(plan, position); i < schedule.length; i++) {
      const cue = schedule[i];
      if (cue.atMs - position > LOOKAHEAD_MS) break;
      const tone = toneFor(cue);
      if (tone) audio.schedule(cueKey(run, cue), tone, now + (cue.atMs - position), now);
    }
  };

  // -------------------------------------------------------------------------------------------------------------
  // Tick
  // -------------------------------------------------------------------------------------------------------------

  /**
   * Advances a running run to `now`: cues first (from the UNCAPPED position, before tickRun, as cues.ts requires), then
   * the automatic finish, the heartbeat and the ahead schedule.
   */
  function step(now: number) {
    if (!run || !plan || run.status !== "running") return;
    const current = run;
    const currentPlan = plan;
    const position = rawPlanPosition(current, now);
    const { cues, marker } = nextCues(currentPlan, cuePrev, position);
    cuePrev = { planMs: position, marker };
    fireCues(current, currentPlan, cues);
    const next = tickRun(current, currentPlan, now);
    if (next.status === "finished") {
      complete(next, now);
      return;
    }
    run = next;
    // abs(): a clock set back must not postpone the heartbeat until the wall time catches up
    if (Math.abs(now - lastHeartbeatAt) >= HEARTBEAT_MS) {
      run = heartbeat(run, now);
      lastHeartbeatAt = now;
      persist();
    } else if (next !== current) {
      // Re-anchored after a clock set back: stored now, so a recovery starts from the corrected clock
      persist();
    }
    scheduleAhead(now);
  }

  function tick() {
    const now = clock.now();
    try {
      step(now);
    } catch {
      // A failing cue or storage never stops the timer: the next tick recomputes everything from the clock
    }
    publish(now);
  }

  // -------------------------------------------------------------------------------------------------------------
  // Finish and save
  // -------------------------------------------------------------------------------------------------------------

  const saveSession = (finished: HiitRun, finishedPlan: CompiledPlan, summary: HiitSummary, now: number): HiitSaveStatus => {
    let session: HiitWorkoutSession | null = null;
    try {
      session = buildWorkoutSession(finished, finishedPlan, summary, now);
    } catch {
      session = null;
    }
    if (!session) return "nothing_to_save";
    try {
      // Already saved (a finish completed again after a reload): never a second copy
      if (sessions.has(session.id)) return "saved";
      if (sessions.add(session)) {
        events.emit({ type: "saved", sessionId: session.id, reason: "finish" });
        return "saved";
      }
    } catch {
      // reported below
    }
    events.emit({ type: "save_failed", sessionId: session.id });
    return "failed";
  };

  const estimate = (summary: HiitSummary, finished: HiitRun): HiitCalorieEstimate | null => {
    if (!estimator) return null;
    try {
      return sanitizeCalories(estimator(summary, finished));
    } catch {
      return null;
    }
  };

  /**
   * The finish procedure, once per run: store the finished run, save the session, push the history, clear the key.
   * Guarded by the run id before any side effect, so a listener that calls finish() while it runs cannot start it again.
   */
  function complete(ended: HiitRun, now: number): HiitHistoryEntry | null {
    if (completedId === ended.id) return result?.id === ended.id ? result : null;
    // A feeling changed from the history while an earlier save of this run had failed is the latest one: the retry
    // saves it, never the older feeling of the copy kept in the active key
    const failedBefore = storage.findHistory(ended.id);
    const finished = failedBefore?.saveStatus === "failed" && failedBefore.rating !== ended.rating ? rateRun(ended, failedBefore.rating) : ended;
    completedId = finished.id;
    const finishedPlan = plan ?? compilePlan(finished.settings);
    stopLoop();
    unsubscribeLifecycle();
    releaseWakeLock();
    run = finished;
    plan = finishedPlan;
    recovered = false;
    // Completed before (here before a reload, or in another tab): a copy of it is never saved again, whatever it holds.
    // A stale copy would otherwise add a partial workout after the full one was synced, or rewrite the history entry.
    const done = storage.findHistory(finished.id);
    if (done && done.saveStatus !== "failed" && result?.id !== finished.id) {
      clearActiveOf(finished.id);
      releaseRunLock();
      result = done;
      publish(now);
      events.emit({ type: "finished", entry: done });
      return done;
    }
    // The finished run first: if the page dies during the steps below, restore() completes it again. Never over the
    // session another tab stored meanwhile (a failed save is still retried from the history entry).
    persistOverOwn();

    const endedAt = finished.endedAt ?? now;
    const summary = summarizeRun(finished, finishedPlan, endedAt);
    const saveStatus = saveSession(finished, finishedPlan, summary, now);
    const previous = storage.findHistory(finished.id);
    const entry: HiitHistoryEntry = {
      v: 1,
      id: finished.id,
      startedAt: finished.startedAt,
      finishedAt: Math.max(finished.startedAt, endedAt),
      format: finished.settings.format,
      settings: finished.settings,
      summary,
      catalog: finished.catalog,
      kcal: estimate(summary, finished) ?? previous?.kcal ?? null,
      rating: finished.rating ?? previous?.rating ?? null,
      saveStatus,
    };
    storage.pushHistory(entry);
    // A failed save keeps the run in the active key: the next restore() tries again, nothing is lost
    if (saveStatus !== "failed") clearActiveOf(finished.id);
    releaseRunLock();
    result = entry;
    publish(now);
    events.emit({ type: "finished", entry });
    return entry;
  }

  /** Ends the run by a user action (finish tap, "next" past the end): pending beeps cut, then the end cue and the save. */
  const endByUser = (finished: HiitRun, now: number): HiitHistoryEntry | null => {
    audio.cancelScheduled();
    const finishedPlan = plan ?? compilePlan(finished.settings);
    const early = finished.segmentFrom < finishedPlan.totalMs;
    fireCues(finished, finishedPlan, [{ type: "finished", atMs: finishedPlan.totalMs }], early);
    return complete(finished, now);
  };

  // -------------------------------------------------------------------------------------------------------------
  // Controls
  // -------------------------------------------------------------------------------------------------------------

  const seek = (targetOf: (plan: CompiledPlan, planMs: number) => number) => {
    if (!run || !plan || run.status === "finished") return;
    const now = clock.now();
    const seekPlan = plan;
    step(now);
    const current = currentRun();
    if (!current || current.status === "finished") return;
    const target = targetOf(seekPlan, planPosition(current, seekPlan, now));
    const seeked = seekRun(current, seekPlan, now, target);
    if (seeked === current) return;
    // The beeps scheduled for the old timeline are wrong now; the same cues may sound again after a seek back
    epoch++;
    audio.reset();
    audio.cancelSpeech();
    if (seeked.status === "finished") {
      endByUser(seeked, now);
      return;
    }
    run = seeked;
    // Cues before the target are done; the start of the interval jumped to fires now (or at resume when paused)
    cuePrev = { planMs: seeked.segmentFrom, marker: silentMarker(seekPlan, seeked.segmentFrom) };
    if (seeked.status === "running") {
      lastHeartbeatAt = now;
      step(now);
    }
    persist();
    publish(now);
  };

  /** True when the local workout history still holds the session (unknown counts as present: never sent remotely then). */
  const hasLocalCopy = (id: string): boolean => {
    try {
      return sessions.has(id);
    } catch {
      return true;
    }
  };

  /** The feeling on the local copy, marked "completed" again so the next sync sends it. */
  const rateLocalCopy = (id: string, rating: number | null): boolean => {
    try {
      return sessions.update(id, { rating, status: "completed" });
    } catch {
      return false;
    }
  };

  /**
   * Sends the pending feelings (local copy gone) through the remote rater, one request per session at a time. "ok" and
   * "not_found" (deleted, or another account's session) end it; "failed" keeps it for the next restore() or rater.
   */
  const sendPendingRatings = () => {
    const rater = remoteRater;
    if (!rater) return;
    for (const entry of storage.readHistory()) {
      if (entry.ratingPending !== true || ratingsInFlight.has(entry.id)) continue;
      const { id, rating } = entry;
      ratingsInFlight.add(id);
      let request: Promise<HiitRemoteRatingOutcome>;
      try {
        request = Promise.resolve(rater(id, rating));
      } catch {
        request = Promise.resolve("failed");
      }
      void request
        .catch((): HiitRemoteRatingOutcome => "failed")
        .then((outcome) => {
          ratingsInFlight.delete(id);
          const current = storage.findHistory(id);
          if (current?.ratingPending !== true) return;
          // Changed while the request ran: the newer feeling is sent now
          if (current.rating !== rating) {
            sendPendingRatings();
            return;
          }
          if (outcome !== "ok" && outcome !== "not_found") return;
          storage.updateHistory(id, { ratingPending: false });
          if (result?.id === id) {
            result = storage.findHistory(id) ?? result;
            publish(clock.now());
          }
          events.emit({ type: "history", sessionId: id });
        });
    }
  };

  // -------------------------------------------------------------------------------------------------------------
  // Tabs and windows
  // -------------------------------------------------------------------------------------------------------------

  let stopElsewhereWatch: (() => void) | null = null;

  /** Another tab runs the stored session (null: none). While it does, a visible page checks again whether it is closed. */
  const setElsewhere = (next: HiitElsewhere | null) => {
    // Same session: the same object, so the store selectors stay stable
    if (next && elsewhere?.id === next.id) return;
    elsewhere = next;
    if (next && !stopElsewhereWatch) {
      stopElsewhereWatch = lifecycle.subscribe((event) => {
        if (event !== "visible" || !elsewhere || (run && run.status !== "finished")) return;
        try {
          // The other tab may have been closed meanwhile: its lock went with it
          checkStored();
        } catch {
          // never let a lifecycle event break the page
        }
      });
    } else if (!next && stopElsewhereWatch) {
      stopElsewhereWatch();
      stopElsewhereWatch = null;
    }
  };

  const elsewhereOf = (stored: HiitRun): HiitElsewhere => ({
    id: stored.id,
    format: stored.settings.format,
    startedAt: stored.startedAt,
  });

  const isCompleted = (id: string): boolean => {
    const entry = storage.findHistory(id);
    return entry !== null && entry.saveStatus !== "failed";
  };

  /** Takes back a stored run this page now owns: completed when finished, otherwise paused at its last heartbeat. */
  const recoverStored = (stored: HiitRun, now: number) => {
    plan = compilePlan(stored.settings);
    if (stored.status === "finished") {
      // Finished but not fully completed (page killed during the save, or the save failed): completed again, once
      complete(stored, now);
      return;
    }
    const restored = recoverRun(stored, now, plan);
    if (restored.status === "finished") {
      complete(restored, now);
      return;
    }
    run = restored;
    recovered = true;
    completedId = null;
    result = null;
    epoch++;
    // Every cue before the position is done: nothing is replayed after a reload
    const position = planPosition(run, plan, now);
    cuePrev = { planMs: position, marker: silentMarker(plan, position) };
    persist();
    publish(now);
  };

  /**
   * The stored session: a finished one is completed now; a running or paused one is taken back only once its lock is
   * granted (a few ms later, takeBack), and left untouched while another tab holds it.
   */
  function checkStored(): HiitRun | null {
    const now = clock.now();
    const stored = storage.readActive();
    if (!stored || stored.status === "finished") {
      setElsewhere(null);
      if (stored) recoverStored(stored, now);
      else publish(now);
      return run;
    }
    if (checkingId === stored.id) return null;
    checkingId = stored.id;
    publish(now);
    const id = stored.id;
    void requestLock(id).then((granted) => takeBack(id, granted));
    return null;
  }

  /** The answer to checkStored()'s lock request for the stored run `id`. */
  function takeBack(id: string, granted: HiitRunLock | null) {
    if (checkingId !== id) {
      granted?.release();
      return;
    }
    checkingId = null;
    try {
      const stored = storage.readActive();
      if (run && run.status !== "finished") {
        granted?.release();
      } else if (stored?.id !== id || stored.status === "finished") {
        // Ended or replaced while the lock was asked: looked at again
        granted?.release();
        setElsewhere(null);
        checkStored();
      } else if (!granted) {
        // Another tab or window runs it: this page leaves it untouched
        setElsewhere(elsewhereOf(stored));
      } else if (isCompleted(id)) {
        // A live copy of a session already completed (here before a reload, or in another tab): taking it back would lose
        // the effort done afterwards, since a completed session is never saved again. The stale copy goes.
        granted.release();
        setElsewhere(null);
        clearActiveOf(id);
      } else {
        setElsewhere(null);
        releaseRunLock();
        try {
          recoverStored(stored, clock.now());
        } finally {
          // Kept only by a run this page now owns: not after a throw, nor for a run completed at once
          if (run?.id === id && run.status !== "finished" && !runLock) runLock = granted;
          else granted.release();
        }
      }
    } catch {
      // A broken storage never breaks the page: nothing is taken back, and the lock goes back unless the run was taken
      if (runLock !== granted) {
        try {
          granted?.release();
        } catch {
          // ignore: the lock goes away with the page anyway
        }
      }
    }
    publish(clock.now());
  }

  /** A paused copy another tab moved on from (possible only without Web Locks): forgotten rather than saved later. */
  const dropStaleCopy = () => {
    stopLoop();
    unsubscribeLifecycle();
    releaseWakeLock();
    audio.cancelScheduled();
    audio.cancelSpeech();
    releaseRunLock();
    run = null;
    plan = null;
    recovered = false;
    completedId = null;
    persistFailed = false;
    epoch++;
  };

  /** Another tab or window wrote the stored session. Never takes a session back: only restore() does, with the lock. */
  const onActiveChanged = () => {
    try {
      if (run?.status === "running") return;
      const stored = storage.readActive();
      if (run?.status === "paused") {
        const copy = run;
        const movedOn =
          (stored?.id === copy.id && (stored.status === "finished" || stored.lastAliveAt > copy.lastAliveAt)) || isCompleted(copy.id);
        if (!movedOn) return;
        dropStaleCopy();
      }
      // No live session in this page: whether one runs in another tab (restore() decides while it asks for a lock)
      if (!stored || stored.status === "finished") setElsewhere(null);
      else if (checkingId === null) setElsewhere(elsewhereOf(stored));
      publish(clock.now());
    } catch {
      // a storage event never breaks the page
    }
  };

  deps.activeChanges.subscribe(onActiveChanged);

  /**
   * Sessions whose save failed (storage full or blocked) are saved again from their history entry, which holds all
   * the saved data needs (summary, catalog, times): the active key alone would be overwritten by the next start.
   */
  const retryFailedSaves = () => {
    for (const entry of storage.readHistory()) {
      if (entry.saveStatus !== "failed") continue;
      let status: HiitSaveStatus = "failed";
      try {
        if (sessions.has(entry.id)) {
          status = "saved";
        } else {
          const session = buildWorkoutSession(runFromEntry(entry), compilePlan(entry.settings), entry.summary, entry.finishedAt);
          if (!session) status = "nothing_to_save";
          else if (sessions.add(session)) {
            status = "saved";
            events.emit({ type: "saved", sessionId: entry.id, reason: "retry" });
          }
        }
      } catch {
        status = "failed";
      }
      if (status === "failed") continue;
      storage.updateHistory(entry.id, { saveStatus: status });
      if (result?.id === entry.id) result = { ...result, saveStatus: status };
    }
  };

  const controller: HiitController = {
    store,

    start(settings, catalog) {
      if (run && run.status !== "finished") throw new HiitControllerError("run_active");
      // A session runs in another tab, or restore() is still asking: a start would overwrite the stored one
      if (elsewhere || checkingId !== null) throw new HiitControllerError("run_active");
      // A live session stored by another tab that this page has not looked at yet (no restore(), no storage event since):
      // never overwritten. The check shows it as running elsewhere, or takes it back when its tab is gone.
      const stored = storage.readActive();
      if (stored && stored.status !== "finished" && stored.id !== run?.id) {
        checkStored();
        throw new HiitControllerError("run_active");
      }
      if (!isStartable(settings)) throw new HiitControllerError("not_startable");
      const id = deps.newId();
      // Inside the tap, before anything else: sound, speech and the wake lock are only allowed from a user gesture
      audio.unlock();
      stopLoop();
      unsubscribeLifecycle();
      releaseWakeLock();
      ensureWakeLock();
      audio.reset();
      // Before the active key is overwritten: a session whose save failed earlier gets another chance
      retryFailedSaves();

      const now = clock.now();
      epoch++;
      completedId = null;
      result = null;
      recovered = false;
      run = startRun(settings, catalog, now, id);
      // Asked before the run is stored: a tab reading it later can never get the lock first
      claimRunLock(run.id);
      plan = compilePlan(run.settings);
      cuePrev = { planMs: 0, marker: INITIAL_CUE_MARKER };
      lastHeartbeatAt = now;
      persist();
      subscribeLifecycle();
      // The first cue (prepare, or the first move) is spoken inside the gesture: iOS only speaks reliably then
      step(now);
      startLoop();
      publish(now);
      return run;
    },

    pause() {
      if (!run || !plan || run.status !== "running") return;
      const now = clock.now();
      const pausePlan = plan;
      step(now);
      const current = currentRun();
      if (!current || current.status !== "running") return;
      const paused = pauseRun(current, now, pausePlan);
      if (paused.status === "finished") {
        complete(paused, now);
        return;
      }
      run = paused;
      stopLoop();
      audio.cancelScheduled();
      audio.cancelSpeech();
      lastHeartbeatAt = now;
      persist();
      publish(now);
    },

    resume() {
      if (!run || !plan || run.status !== "paused") return;
      // Inside the tap: resumes an interrupted audio context (Safari) and asks for the wake lock again
      audio.unlock();
      ensureWakeLock();
      const now = clock.now();
      const resumed = resumeRun(run, now, plan);
      if (resumed.status === "finished") {
        complete(resumed, now);
        return;
      }
      run = resumed;
      recovered = false;
      lastHeartbeatAt = now;
      persist();
      subscribeLifecycle();
      step(now);
      startLoop();
      publish(now);
    },

    next() {
      seek(nextTargetMs);
    },

    previous() {
      seek((targetPlan, planMs) => previousTargetMs(targetPlan, planMs));
    },

    finish() {
      if (!run || !plan) return result;
      const now = clock.now();
      const finishPlan = plan;
      if (run.status === "finished") return complete(run, now);
      // A plan end already reached is an automatic finish, dated at the exact end, with its own cues
      step(now);
      const current = currentRun();
      if (!current) return result;
      if (current.status === "finished") return complete(current, now);
      return endByUser(finishRun(current, finishPlan, now), now);
    },

    discard() {
      const liveId = run !== null && run.status !== "finished" ? run.id : null;
      stopLoop();
      unsubscribeLifecycle();
      releaseWakeLock();
      audio.reset();
      audio.cancelSpeech();
      // A finished run is only closed; its active key is kept when its save failed (restore() retries it)
      if (liveId !== null) clearActiveOf(liveId);
      releaseRunLock();
      run = null;
      plan = null;
      result = null;
      recovered = false;
      completedId = null;
      persistFailed = false;
      epoch++;
      publish(clock.now());
    },

    setRating(rating, sessionId) {
      const value = validRating(rating);
      const now = clock.now();
      const ownRun = run && run.status === "finished" && (sessionId === undefined || sessionId === run.id) ? run : null;
      const id = ownRun ? ownRun.id : sessionId;
      if (!id) return false;
      const entry = result?.id === id ? result : storage.findHistory(id);

      let ok = entry !== null;
      if (ownRun) {
        run = rateRun(ownRun, value);
        ok = true;
        // Still in the active key after a failed save: the retry at the next restore() carries the feeling too (the history
        // entry carries it anyway, so the session another tab stored meanwhile is never overwritten for it)
        if (entry?.saveStatus === "failed") persistOverOwn();
      }
      if (entry) {
        // Saved, but the local copy is gone (uploaded and removed by the sync, or deleted by the user): never saved
        // again here, a deleted workout would come back. The server copy gets it through the remote rater (update only).
        const remote = entry.saveStatus === "saved" && !hasLocalCopy(id);
        ok = storage.updateHistory(id, { rating: value, ratingPending: remote }) && ok;
        if (result?.id === id) result = storage.findHistory(id) ?? { ...result, rating: value };
        if (remote) {
          // A summary reopened from its URL is not the in-memory result: it re-reads its entry on this event
          events.emit({ type: "history", sessionId: id });
          sendPendingRatings();
        } else if (entry.saveStatus === "saved") {
          const saved = rateLocalCopy(id, value);
          if (saved) events.emit({ type: "saved", sessionId: id, reason: "rating" });
          ok = saved && ok;
        }
      }
      publish(now);
      return ok;
    },

    setRemoteRater(rater) {
      remoteRater = typeof rater === "function" ? rater : null;
      sendPendingRatings();
    },

    forgetSession(sessionId) {
      if (typeof sessionId !== "string" || sessionId === "") return;
      storage.removeHistory(sessionId);
      // A finished copy still in the active key (its save had failed) would be saved again by the next restore()
      const stored = storage.readActive();
      if (stored?.id === sessionId && stored.status === "finished") storage.clearActive();
      let changed = false;
      if (result?.id === sessionId) {
        result = null;
        changed = true;
      }
      if (run?.id === sessionId && run.status === "finished") {
        run = null;
        plan = null;
        changed = true;
      }
      if (changed) publish(clock.now());
    },

    restore() {
      sendPendingRatings();
      if (run) return run;
      retryFailedSaves();
      return checkStored();
    },

    recheck() {
      if (run && run.status !== "finished") return;
      try {
        checkStored();
      } catch {
        // A broken storage never breaks the page
      }
    },

    setCuePrefs(sound, voice, vibration) {
      const prefs = { sound: sound === true, voice: voice === true, vibration: vibration === true };
      const now = clock.now();
      if (run && run.status !== "finished") {
        run = { ...run, settings: { ...run.settings, ...prefs } };
        if (!prefs.sound) audio.cancelScheduled();
        if (!prefs.voice) audio.cancelSpeech();
        persist();
        scheduleAhead(now);
      }
      // Remembered for the next session too (the setup screen reads the stored settings)
      const stored = storage.readSettings() ?? (run ? run.settings : null);
      if (stored) storage.writeSettings({ ...stored, ...prefs });
      publish(now);
    },

    unlockAudio() {
      audio.unlock();
      if (run?.status === "running") {
        const now = clock.now();
        audio.cancelScheduled();
        scheduleAhead(now);
      }
    },

    setCueFormatter(next) {
      formatter = next;
    },

    setCalorieEstimator(next) {
      estimator = next;
    },

    recordCalories(sessionId, value) {
      const clean = sanitizeCalories(value);
      if (!clean) return false;
      const ok = storage.updateHistory(sessionId, { kcal: clean });
      if (result?.id === sessionId) {
        result = { ...result, kcal: clean };
        publish(clock.now());
      }
      return ok;
    },

    subscribe: (listener) => events.subscribe(listener),

    history: () => storage.readHistory(),

    historyEntry: (id) => (result?.id === id ? result : storage.findHistory(id)),
  };

  return controller;
}

// ---------------------------------------------------------------------------------------------------------------
// Browser wiring
// ---------------------------------------------------------------------------------------------------------------

const browserClock: HiitClock = {
  now: () => Date.now(),
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

const documentLifecycle: HiitLifecycle = {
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

/** The "storage" event: fired in the other tabs and windows of this origin when one of them writes the active key. */
const windowActiveChanges: HiitActiveChanges = {
  subscribe(listener) {
    if (typeof window === "undefined") return () => undefined;
    const onStorage = (event: StorageEvent) => {
      // key null: the whole storage was cleared
      if (event.key === HIIT_ACTIVE_KEY || event.key === null) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  },
};

/** The local workout history (workout-session.local.ts); the UI syncs it to the server on the "saved" event. */
const localWorkoutSessions: HiitSessionSink = {
  has: (id) => workoutSessionLocal.getById(id) !== undefined,
  add(session) {
    const written = workoutSessionLocal.add(session);
    // Read back: the write can be refused (storage full) and older versions of add() did not say so
    return written !== false && workoutSessionLocal.getById(session.id) !== undefined;
  },
  update(id, patch) {
    if (!workoutSessionLocal.getById(id)) return false;
    workoutSessionLocal.update(id, patch);
    // Read back: the write can be refused (storage full)
    const stored = workoutSessionLocal.getById(id);
    return stored?.status === patch.status && (stored.rating ?? null) === patch.rating;
  },
};

/** UUID v4 (crypto.getRandomValues fallback for browsers without randomUUID, Safari < 15.4). */
export function newHiitId(): string {
  const cryptoApi = typeof crypto === "undefined" ? undefined : crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  if (cryptoApi && typeof cryptoApi.getRandomValues === "function") cryptoApi.getRandomValues(bytes);
  else throw new Error("No secure random source for the session id");
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const GLOBAL_KEY = "__sahafitHiitController";

/** The page's controller. Kept on globalThis so a hot reload in development never runs two timers for one session. */
export function getHiitController(): HiitController {
  const holder = globalThis as typeof globalThis & { [GLOBAL_KEY]?: HiitController };
  let controller = holder[GLOBAL_KEY];
  if (!controller) {
    controller = createHiitController({
      clock: browserClock,
      lifecycle: documentLifecycle,
      storage: getHiitStorage(),
      audio: createHiitAudio(),
      createWakeLock: () => createWakeLock(),
      sessions: localWorkoutSessions,
      locks: getHiitRunLocks(),
      activeChanges: windowActiveChanges,
      newId: newHiitId,
    });
    holder[GLOBAL_KEY] = controller;
  }
  return controller;
}

/**
 * The controller's store as a React hook. With zustand 5 a selector must return a stable value (a field, or use
 * useShallow for an object), otherwise React re-renders forever. `now` changes every 250 ms while running: select only
 * what a component shows.
 */
export function useHiitStore(): HiitState;
export function useHiitStore<T>(selector: (state: HiitState) => T): T;
export function useHiitStore<T>(selector?: (state: HiitState) => T): T | HiitState {
  const select = (selector ?? ((state: HiitState) => state)) as (state: HiitState) => T | HiitState;
  return useStore(getHiitController().store, select);
}
