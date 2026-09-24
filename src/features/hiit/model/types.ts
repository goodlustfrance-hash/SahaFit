/**
 * Shared vocabulary of the Cardio HIIT / Tabata module.
 *
 * A session is a plan (compiled from the settings) lived on a wall clock: every number shown or saved is recomputed from
 * timestamps, never from a decrementing counter, so a throttled or hidden page cannot stretch an interval.
 * Content (moves, presets, MET values) is written by SahaFit's development team and is not yet validated by a coach.
 */

export type HiitFormat = "tabata" | "hiit";
export type HiitLevel = "beginner" | "intermediate" | "advanced";
/** Bodyweight moves are always available; these are the optional extras. */
export type HiitEquipment = "rope" | "kettlebell";
export type ExerciseMode = "single" | "alternate" | "circuit";
export type IntervalKind = "prepare" | "warmup" | "work" | "rest" | "block_rest" | "cooldown";

export interface HiitSettings {
  v: 1;
  format: HiitFormat;
  /** Tabata forces 20 / 10 / 8. */
  workS: number;
  restS: number;
  /** Rounds per block. */
  rounds: number;
  blocks: number;
  blockRestS: number;
  prepareS: number;
  warmupS: number;
  cooldownS: number;
  level: HiitLevel;
  equipment: HiitEquipment[];
  lowImpact: boolean;
  exerciseMode: ExerciseMode;
  /** Move keys (see hiit-moves.ts), in the order the exercise mode reads them. */
  moves: string[];
  sound: boolean;
  voice: boolean;
  vibration: boolean;
}

export interface PlanInterval {
  index: number;
  kind: IntervalKind;
  /** Plan time in ms: integers, contiguous, durationMs > 0. */
  startMs: number;
  durationMs: number;
  /** 1-based for work, rest and block_rest (the block that just ended); null otherwise. */
  block: number | null;
  /** 1-based for work and rest (the rest after round r); null otherwise. */
  round: number | null;
  /** Move of a work interval, null otherwise. */
  move: string | null;
  /** Move of the next work interval, for the intervals before one (prepare, warm-up, rest, block rest); null otherwise. */
  nextMove: string | null;
  /** The very last work interval of the session. */
  lastWork: boolean;
}

export interface CompiledPlan {
  intervals: PlanInterval[];
  totalMs: number;
  workMs: number;
  /** blocks × rounds. */
  plannedRounds: number;
  blocks: number;
}

export interface ClockState {
  accumulatedMs: number;
  /** Wall ms of the last start or resume, null while paused. */
  runningSince: number | null;
}

/** What the timer needs to know about a move once the session started (snapshot, so a recovered run never needs the page). */
export interface HiitCatalogEntry {
  /** Exercise row id, null when the move does not exist in the database (then it is never saved as an exercise). */
  exerciseId: string | null;
  nameFr: string;
  nameEn: string;
}

export type HiitRunStatus = "running" | "paused" | "finished";

export interface HiitRun {
  v: 1;
  /** "hiit-" + uuid: kept as the workout session primary key on the server. */
  id: string;
  /** Frozen copy of the settings at start. */
  settings: HiitSettings;
  catalog: Record<string, HiitCatalogEntry>;
  status: HiitRunStatus;
  /** Wall ms. */
  startedAt: number;
  endedAt: number | null;
  /** Closed plan-time segments actually lived (a seek or the finish closes the open segment). */
  lived: Array<{ from: number; to: number }>;
  /** Plan ms where the open segment starts. */
  segmentFrom: number;
  /** Active time inside the open segment. */
  clock: ClockState;
  /** Heartbeat, wall ms: after a reload, time past it is never counted. */
  lastAliveAt: number;
  /** Feeling 1–5, saved as WorkoutSession.rating. */
  rating: number | null;
}

export interface HiitPosition {
  index: number;
  interval: PlanInterval | null;
  elapsedInMs: number;
  remainingMs: number;
  totalRemainingMs: number;
  done: boolean;
}

export interface MoveSetSummary {
  plannedMs: number;
  doneMs: number;
}

export interface HiitSummary {
  /** Start tap → end, pauses included. */
  elapsedMs: number;
  /** Plan time lived, prepare excluded. */
  activeMs: number;
  pausedMs: number;
  effortMs: number;
  restMs: number;
  warmupMs: number;
  cooldownMs: number;
  /** Work intervals lived in full. */
  roundsCompleted: number;
  roundsPlanned: number;
  completedPlan: boolean;
  perMove: Array<{ move: string; effortMs: number; sets: MoveSetSummary[] }>;
  perKind: Record<IntervalKind, number>;
}

export interface HiitCalorieEstimate {
  status: "estimated" | "unavailable";
  reason: "no_weight" | "no_effort" | null;
  totalKcal: number | null;
  activeKcal: number | null;
  model: "compendium-hiit-v1";
}
