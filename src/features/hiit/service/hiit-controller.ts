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
import { getHiitStorage, sanitizeCalories } from "./hiit-storage";
import { createHiitEvents } from "./hiit-events";
import { createHiitAudio } from "./hiit-audio";

import type { StoreApi } from "zustand/vanilla";
import type { WakeLockController, WakeLockState } from "@/features/running/service/wake-lock";
import type { HiitWorkoutSession } from "../model/workout-session";
import type {
  CompiledPlan,
  HiitCalorieEstimate,
  HiitCatalogEntry,
  HiitRun,
  HiitSettings,
  HiitSummary,
  PlanInterval,
} from "../model/types";
import type { Cue, CueMarker } from "../model/cues";
import type { HiitHistoryEntry, HiitSaveStatus, HiitStorage } from "./hiit-storage";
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
   * Throws HiitControllerError("run_active") while a session is running or paused, ("not_startable") without a move.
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
   * history and the saved workout session (marked "completed" again, or saved again when the sync already removed the
   * local copy), then emits "saved" so the UI syncs. False when there is nothing to rate or the write failed.
   */
  setRating(rating: number | null, sessionId?: string): boolean;
  /**
   * On page load (the HIIT screen, and the app-wide mini bar): brings back the stored session (a running one paused at
   * its last heartbeat; a finished one completed and shown as finished) and retries saves that failed. Idempotent.
   */
  restore(): HiitRun | null;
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

export interface HiitControllerDeps {
  clock: HiitClock;
  lifecycle: HiitLifecycle;
  storage: HiitStorage;
  audio: HiitAudio;
  /** One wake lock controller per session (created at start or at the first resume after a restore). */
  createWakeLock(): WakeLockController;
  sessions: HiitSessionSink;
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
});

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
  const { clock, lifecycle, storage, audio, sessions } = deps;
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

  audio.subscribe((state) => store.setState({ audio: state }));
  store.setState({ audio: audio.state() });

  const publish = (now: number) => {
    store.setState({ run, plan, now, recovered, result, persistFailed });
  };

  // Read through a function: TypeScript keeps narrowings of `run` across calls that replace it (step, complete)
  const currentRun = (): HiitRun | null => run;

  const persist = () => {
    if (!run) return;
    persistFailed = !storage.writeActive(run);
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
    if (prefs.voice && text) audio.speak(text);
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
  function complete(finished: HiitRun, now: number): HiitHistoryEntry | null {
    if (completedId === finished.id) return result?.id === finished.id ? result : null;
    completedId = finished.id;
    const finishedPlan = plan ?? compilePlan(finished.settings);
    stopLoop();
    unsubscribeLifecycle();
    releaseWakeLock();
    run = finished;
    plan = finishedPlan;
    recovered = false;
    // The finished run first: if the page dies during the steps below, restore() completes it again
    persist();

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
    if (saveStatus !== "failed") storage.clearActive();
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

  const rateSavedSession = (target: HiitRun, targetPlan: CompiledPlan, summary: HiitSummary, rating: number | null): boolean => {
    try {
      if (sessions.has(target.id)) return sessions.update(target.id, { rating, status: "completed" });
      // The sync already uploaded and removed the local copy: saved again, so the next sync sends the feeling
      const session = buildWorkoutSession(target, targetPlan, summary, target.endedAt ?? clock.now());
      return session ? sessions.add(session) : false;
    } catch {
      return false;
    }
  };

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
      const live = run !== null && run.status !== "finished";
      stopLoop();
      unsubscribeLifecycle();
      releaseWakeLock();
      audio.reset();
      audio.cancelSpeech();
      // A finished run is only closed; its active key is kept when its save failed (restore() retries it)
      if (live) storage.clearActive();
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
        // Still in the active key after a failed save: the retry at the next restore() carries the feeling too
        if (entry?.saveStatus === "failed") persist();
      }
      if (entry) {
        ok = storage.updateHistory(id, { rating: value }) && ok;
        if (result?.id === id) result = { ...result, rating: value };
        if (entry.saveStatus === "saved") {
          const rated = currentRun();
          const own = ownRun && rated && plan ? { target: rated, targetPlan: plan } : null;
          const target = own ? own.target : { ...runFromEntry(entry), rating: value };
          const saved = rateSavedSession(target, own ? own.targetPlan : compilePlan(entry.settings), entry.summary, value);
          if (saved) events.emit({ type: "saved", sessionId: id, reason: "rating" });
          ok = saved && ok;
        }
      }
      publish(now);
      return ok;
    },

    restore() {
      if (run) return run;
      retryFailedSaves();
      const stored = storage.readActive();
      if (!stored) return null;
      const now = clock.now();
      plan = compilePlan(stored.settings);
      if (stored.status === "finished") {
        // Finished but not fully completed (page killed during the save, or the save failed): completed again, once
        complete(stored, now);
        return run;
      }
      const restored = recoverRun(stored, now, plan);
      if (restored.status === "finished") {
        complete(restored, now);
        return run;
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
      return run;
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
