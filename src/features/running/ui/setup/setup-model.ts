import { STEP_LENGTH_MAX_M, STEP_LENGTH_MIN_M } from "../../model/stride";
import { isValidIntervalPlan, MAX_INTERVAL_REPEATS } from "../../model/intervals";
import { DEFAULT_RUN_SETTINGS } from "../../model/config";
import { autoPauseAvailable } from "../../model/auto-pause";

import type { IntervalPlan, IntervalTarget, RunConfig, RunGoal, RunMode, RunSettings } from "../../model/types";

/**
 * Setup screen state and its translation into the RunConfig stored with the run.
 *
 * Goal values are kept as the text typed by the runner (a French user types "5,5"): they are parsed only when the
 * config is built, and an invalid value is reported, never replaced by a default. The weight and the step length are
 * copied into the config as they are (null when unknown): no default weight, no guessed step length.
 */

export const RUN_MODES: readonly RunMode[] = ["free", "distance_goal", "duration_goal", "intervals", "treadmill"];

export const DISTANCE_GOAL_PRESETS_M = [1_000, 3_000, 5_000, 10_000, 15_000, 21_097.5, 42_195] as const;
export const DURATION_GOAL_PRESETS_MIN = [15, 20, 30, 45, 60, 90, 120] as const;
export const WARMUP_PRESETS_MIN = [5, 10, 15, 20] as const;
export const COOLDOWN_PRESETS_MIN = [5, 10, 15] as const;
export const WORK_TIME_PRESETS_S = [20, 30, 45, 60, 90, 120, 180, 240, 300, 480, 600] as const;
export const WORK_DISTANCE_PRESETS_M = [100, 200, 300, 400, 500, 600, 800, 1_000, 1_200, 1_600, 2_000] as const;
export const RECOVERY_TIME_PRESETS_S = [15, 30, 45, 60, 90, 120, 180, 300] as const;
export const RECOVERY_DISTANCE_PRESETS_M = [100, 200, 400, 800] as const;

/** Upper bound of the repeat stepper (the model accepts up to MAX_INTERVAL_REPEATS). */
export const MAX_SETUP_REPEATS = Math.min(50, MAX_INTERVAL_REPEATS);
export const MIN_GOAL_DISTANCE_KM = 0.1;
export const MAX_GOAL_DISTANCE_KM = 500;
export const MIN_GOAL_DURATION_MIN = 1;
export const MAX_GOAL_DURATION_MIN = 24 * 60;

export type IntervalTargetKind = IntervalTarget["type"];

export interface IntervalDraft {
  /** Minutes, null = no warm-up. */
  warmupMin: number | null;
  workKind: IntervalTargetKind;
  workSeconds: number;
  workMeters: number;
  recoveryKind: IntervalTargetKind;
  recoverySeconds: number;
  recoveryMeters: number;
  repeats: number;
  /** Minutes, null = no cool-down. */
  cooldownMin: number | null;
}

export interface RunSetupState {
  mode: RunMode;
  /** Text typed for the distance goal, in km. */
  distanceKm: string;
  /** Text typed for the duration goal, in minutes. */
  durationMin: string;
  intervals: IntervalDraft;
  settings: RunSettings;
}

export const DEFAULT_INTERVAL_DRAFT: IntervalDraft = {
  warmupMin: 10,
  workKind: "distance",
  workSeconds: 60,
  workMeters: 400,
  recoveryKind: "time",
  recoverySeconds: 90,
  recoveryMeters: 200,
  repeats: 6,
  cooldownMin: 5,
};

export const DEFAULT_SETUP_STATE: RunSetupState = {
  mode: "free",
  distanceKm: "5",
  durationMin: "30",
  intervals: DEFAULT_INTERVAL_DRAFT,
  settings: DEFAULT_RUN_SETTINGS,
};

/** "5,5" / "5.5" / " 10 " → number; anything else (empty, "5km", "1e3", "-2") → null. */
export function parseDecimalInput(text: string): number | null {
  const normalized = text.trim().replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,4})?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** Distance goal in metres from the typed km, null when missing or out of range. */
export function parseDistanceGoalM(text: string): number | null {
  const km = parseDecimalInput(text);
  if (km === null || km < MIN_GOAL_DISTANCE_KM || km > MAX_GOAL_DISTANCE_KM) return null;
  // Rounded to the decimetre: "21,0975" stays exactly the half marathon, float noise (21097.499999) does not
  return Math.round(km * 1000 * 10) / 10;
}

/** Duration goal in ms from the typed minutes, null when missing or out of range. */
export function parseDurationGoalMs(text: string): number | null {
  const minutes = parseDecimalInput(text);
  if (minutes === null || minutes < MIN_GOAL_DURATION_MIN || minutes > MAX_GOAL_DURATION_MIN) return null;
  return Math.round(minutes * 60) * 1000;
}

/** Text shown in the input for a preset distance (km, dot decimal, no trailing zeros). */
export function kmText(meters: number): string {
  return String(Math.round((meters / 1000) * 10_000) / 10_000);
}

export function intervalPlanFromDraft(draft: IntervalDraft): IntervalPlan {
  const target = (kind: IntervalTargetKind, seconds: number, meters: number): IntervalTarget =>
    kind === "time" ? { type: "time", ms: seconds * 1000 } : { type: "distance", meters };
  return {
    warmup: draft.warmupMin === null ? null : { type: "time", ms: draft.warmupMin * 60_000 },
    work: target(draft.workKind, draft.workSeconds, draft.workMeters),
    recovery: target(draft.recoveryKind, draft.recoverySeconds, draft.recoveryMeters),
    repeats: draft.repeats,
    cooldown: draft.cooldownMin === null ? null : { type: "time", ms: draft.cooldownMin * 60_000 },
  };
}

export type SetupError = "distance_goal" | "duration_goal" | "intervals";

export interface SetupExtras {
  /** Weight from the fitness profile (kg), null when unknown. */
  weightKg: number | null;
  /** Calibrated length of ONE step (m), null when not calibrated. */
  stepLengthM: number | null;
}

export type BuildConfigResult = { ok: true; config: RunConfig } | { ok: false; error: SetupError };

const isValidWeight = (kg: number | null): kg is number => kg !== null && Number.isFinite(kg) && kg >= 30 && kg <= 300;
const isValidStepLength = (m: number | null): m is number =>
  m !== null && Number.isFinite(m) && m >= STEP_LENGTH_MIN_M && m <= STEP_LENGTH_MAX_M;

export function buildRunConfig(state: RunSetupState, extras: SetupExtras): BuildConfigResult {
  let goal: RunGoal | null = null;
  if (state.mode === "distance_goal") {
    const meters = parseDistanceGoalM(state.distanceKm);
    if (meters === null) return { ok: false, error: "distance_goal" };
    goal = { type: "distance", meters };
  } else if (state.mode === "duration_goal") {
    const ms = parseDurationGoalMs(state.durationMin);
    if (ms === null) return { ok: false, error: "duration_goal" };
    goal = { type: "duration", ms };
  }

  let intervals: IntervalPlan | null = null;
  if (state.mode === "intervals") {
    intervals = intervalPlanFromDraft(state.intervals);
    if (!isValidIntervalPlan(intervals)) return { ok: false, error: "intervals" };
  }

  const treadmill = state.mode === "treadmill";
  const settings: RunSettings = {
    ...state.settings,
    // Without GPS there is no position to detect a stop, and no distance to cut laps. In an interval session the
    // automatic pause would freeze the recovery countdown of a runner standing still (see autoPauseAvailable).
    autoPause: autoPauseAvailable(state.mode) ? state.settings.autoPause : false,
    autoLapMeters: treadmill ? null : state.settings.autoLapMeters,
  };
  const weightKg = isValidWeight(extras.weightKg) ? extras.weightKg : null;
  const stepLengthM = isValidStepLength(extras.stepLengthM) ? extras.stepLengthM : null;

  return {
    ok: true,
    config: {
      mode: state.mode,
      goal,
      intervals,
      settings,
      weightKg,
      weightSource: weightKg === null ? null : "profile",
      stepLengthM,
      stepLengthSource: stepLengthM === null ? null : "calibration",
    },
  };
}

const pick = <T>(value: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);
const pickNumber = (value: unknown, allowed: readonly number[], fallback: number): number =>
  typeof value === "number" && allowed.includes(value) ? value : fallback;
const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
const nullableFrom = <T extends number>(value: unknown, allowed: readonly T[], fallback: T | null): T | null =>
  value === null ? null : pick(value, allowed, fallback as T);

/**
 * Preferences saved from a previous setup, read back defensively: anything unknown or out of range falls back to the
 * default of that field (the stored object may come from an older version of the app).
 */
export function sanitizeSetupState(raw: unknown): RunSetupState {
  if (!raw || typeof raw !== "object") return DEFAULT_SETUP_STATE;
  const source = raw as Partial<Record<keyof RunSetupState, unknown>>;
  const draft = (source.intervals && typeof source.intervals === "object" ? source.intervals : {}) as Partial<Record<keyof IntervalDraft, unknown>>;
  const settings = (source.settings && typeof source.settings === "object" ? source.settings : {}) as Partial<Record<keyof RunSettings, unknown>>;
  const defaults = DEFAULT_INTERVAL_DRAFT;
  const repeats = typeof draft.repeats === "number" && Number.isInteger(draft.repeats) ? draft.repeats : defaults.repeats;

  return {
    mode: pick(source.mode, RUN_MODES, DEFAULT_SETUP_STATE.mode),
    distanceKm: typeof source.distanceKm === "string" && source.distanceKm.length <= 12 ? source.distanceKm : DEFAULT_SETUP_STATE.distanceKm,
    durationMin: typeof source.durationMin === "string" && source.durationMin.length <= 12 ? source.durationMin : DEFAULT_SETUP_STATE.durationMin,
    intervals: {
      warmupMin: nullableFrom(draft.warmupMin, WARMUP_PRESETS_MIN, defaults.warmupMin),
      workKind: pick(draft.workKind, ["time", "distance"] as const, defaults.workKind),
      workSeconds: pickNumber(draft.workSeconds, WORK_TIME_PRESETS_S, defaults.workSeconds),
      workMeters: pickNumber(draft.workMeters, WORK_DISTANCE_PRESETS_M, defaults.workMeters),
      recoveryKind: pick(draft.recoveryKind, ["time", "distance"] as const, defaults.recoveryKind),
      recoverySeconds: pickNumber(draft.recoverySeconds, RECOVERY_TIME_PRESETS_S, defaults.recoverySeconds),
      recoveryMeters: pickNumber(draft.recoveryMeters, RECOVERY_DISTANCE_PRESETS_M, defaults.recoveryMeters),
      repeats: Math.min(Math.max(repeats, 1), MAX_SETUP_REPEATS),
      cooldownMin: nullableFrom(draft.cooldownMin, COOLDOWN_PRESETS_MIN, defaults.cooldownMin),
    },
    settings: {
      autoPause: bool(settings.autoPause, DEFAULT_RUN_SETTINGS.autoPause),
      autoLapMeters: settings.autoLapMeters === null ? null : settings.autoLapMeters === 1000 ? 1000 : DEFAULT_RUN_SETTINGS.autoLapMeters,
      voice: bool(settings.voice, DEFAULT_RUN_SETTINGS.voice),
      vibrate: bool(settings.vibrate, DEFAULT_RUN_SETTINGS.vibrate),
      keepScreenOn: bool(settings.keepScreenOn, DEFAULT_RUN_SETTINGS.keepScreenOn),
      countSteps: bool(settings.countSteps, DEFAULT_RUN_SETTINGS.countSteps),
    },
  };
}
