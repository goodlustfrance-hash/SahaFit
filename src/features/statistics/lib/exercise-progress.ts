import { readSetValues } from "./set-values";
import { dayStart, mondayOf, toTime } from "./calendar";

import type { WeightUnit } from "@/shared/lib/weight-conversion";
import type { StatisticsTimeframe } from "@/shared/constants/statistics";
import type { SetValues, StatisticsSetLike } from "./set-values";

import { convertWeight } from "@/shared/lib/weight-conversion";

/**
 * Progress of one exercise, computed from the workout sessions themselves (the same list as the overview: the sessions
 * of the account plus the ones of this device not uploaded yet, or the device only for a guest), so every source counts
 * as soon as it is saved: the workout builder, the HIIT timer and the guided bag rounds. The API routes use the same
 * functions on the server copies.
 *
 * What is meaningful depends on what was logged (the "metric" of the exercise in the period):
 * - weight: some set has a weight → heaviest set per day, estimated 1RM per day, weekly volume (weight × reps).
 * - reps: reps without weight (bodyweight) → most reps in one set per day, reps per week.
 * - time: time only (plank, HIIT intervals, bag rounds) → longest set per day, time per week.
 * Units are never mixed: a weight metric leaves out the sets without weight, a reps metric leaves out the seconds (the
 * HIIT timer saves TIME sets on rep exercises such as push-ups).
 */

export type ProgressMetric = "weight" | "reps" | "time";

export interface ProgressSetLike extends StatisticsSetLike {
  completed: boolean;
}

export interface ProgressExerciseLike {
  id: string;
  name?: string | null;
  nameEn?: string | null;
  sets?: readonly ProgressSetLike[] | null;
}

export interface ProgressSessionLike<E extends ProgressExerciseLike = ProgressExerciseLike> {
  id: string;
  startedAt: string | Date;
  endedAt?: string | Date | null;
  exercises?: readonly E[] | null;
}

export interface ProgressPoint {
  /** ISO instant of 00:00 local time of the day */
  date: string;
  value: number;
}

export interface ProgressWeek {
  /** ISO instant of Monday 00:00 local time */
  weekStart: string;
  /** Weight × reps (in the requested unit), reps or seconds, by metric */
  value: number;
  /** Sets that make up the value */
  sets: number;
}

export interface ExerciseProgress {
  /** null when the exercise has no completed set with a weight, reps or time in the period */
  metric: ProgressMetric | null;
  /** Per training day: heaviest weight, most reps in one set, or longest set in seconds, by metric */
  best: ProgressPoint[];
  /** Per training day: best estimated 1RM (weight metric, sets with weight and reps only) */
  oneRepMax: ProgressPoint[];
  /** Every week of the period, oldest first, empty weeks included */
  weeks: ProgressWeek[];
  /** Sessions of the period with at least one usable set */
  sessionCount: number;
}

export interface TrainedExercise<E extends ProgressExerciseLike = ProgressExerciseLike> {
  id: string;
  /** The exercise as saved in its most recent session (names, image, video) */
  exercise: E;
  /** ISO start of the most recent session */
  lastTrainedAt: string;
  sessionCount: number;
  metric: ProgressMetric;
}

/** Weeks shown per timeframe: the current week and the ones before it. */
export const TIMEFRAME_WEEKS: Record<StatisticsTimeframe, number> = {
  "4weeks": 4,
  "8weeks": 8,
  "12weeks": 12,
  "1year": 52,
};

/** First instant of a timeframe: Monday 00:00 of the oldest week, so that the weekly bars are whole weeks. */
export function timeframeStart(timeframe: StatisticsTimeframe, now: Date): Date {
  const start = mondayOf(now);
  start.setDate(start.getDate() - 7 * ((TIMEFRAME_WEEKS[timeframe] ?? TIMEFRAME_WEEKS["8weeks"]) - 1));
  return start;
}

/**
 * Epley estimate: 1RM = weight × (1 + reps ÷ 30), 0 without weight or reps. A single rep is the max itself (the
 * formula would add 3 %).
 */
export function estimateOneRepMax(weight: number, reps: number): number {
  if (!(weight > 0) || !(reps > 0) || !Number.isFinite(weight) || !Number.isFinite(reps)) return 0;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

/**
 * One copy per workout. The service lists the local copies not marked synced first, then the server copies: a session
 * already uploaded whose local copy is not marked synced yet (changed during the upload, or the upload still running)
 * is in both, under the same id (the server keeps the client id). The first copy is kept.
 */
export function uniqueSessions<T extends { id: string; serverId?: string }>(sessions: readonly T[]): T[] {
  const seen = new Set<string>();
  return sessions.filter((session) => {
    const keys = [session.id, session.serverId].filter((key): key is string => typeof key === "string" && key.length > 0);
    if (keys.some((key) => seen.has(key))) return false;
    keys.forEach((key) => seen.add(key));
    return true;
  });
}

const round1 = (value: number) => Math.round(value * 10) / 10;

const isUsable = (values: SetValues) => values.weight > 0 || values.reps > 0 || values.seconds > 0;

/** Metric of a group of sets: weight first, then reps, then time. */
function metricOf(values: readonly SetValues[]): ProgressMetric | null {
  if (values.some((value) => value.weight > 0)) return "weight";
  if (values.some((value) => value.reps > 0)) return "reps";
  if (values.some((value) => value.seconds > 0)) return "time";
  return null;
}

/** Completed sets with a value of `exerciseId` in a finished session (an exercise can appear twice in one session). */
function usableSets(session: ProgressSessionLike, exerciseId: string): SetValues[] {
  if (!session.endedAt) return [];
  return (session.exercises ?? [])
    .filter((exercise) => exercise.id === exerciseId)
    .flatMap((exercise) => (exercise.sets ?? []).filter((set) => set.completed).map(readSetValues))
    .filter(isUsable);
}

/**
 * Exercises with at least one completed set with a value in a finished session, most recently trained first. Only
 * these can show a progression; the metric is the one of all their sets.
 */
export function trainedExercises<E extends ProgressExerciseLike>(sessions: readonly ProgressSessionLike<E>[]): TrainedExercise<E>[] {
  const byId = new Map<string, { exercise: E; last: number; sessions: Set<string>; values: SetValues[] }>();

  for (const session of sessions) {
    const started = toTime(session.startedAt);
    if (!session.endedAt || Number.isNaN(started)) continue;
    for (const exercise of session.exercises ?? []) {
      const values = usableSets({ ...session, exercises: [exercise] }, exercise.id);
      if (values.length === 0) continue;
      const entry = byId.get(exercise.id) ?? { exercise, last: started, sessions: new Set<string>(), values: [] };
      if (started >= entry.last) {
        entry.last = started;
        entry.exercise = exercise;
      }
      entry.sessions.add(session.id);
      entry.values.push(...values);
      byId.set(exercise.id, entry);
    }
  }

  return [...byId.entries()]
    .map(([id, entry]) => ({
      id,
      exercise: entry.exercise,
      lastTrainedAt: new Date(entry.last).toISOString(),
      sessionCount: entry.sessions.size,
      metric: metricOf(entry.values) as ProgressMetric,
    }))
    .sort((a, b) => b.lastTrainedAt.localeCompare(a.lastTrainedAt));
}

export interface ExerciseProgressOptions {
  timeframe: StatisticsTimeframe;
  now: Date;
  /** Unit of the weights, 1RM and volume returned (sets logged in the other unit are converted) */
  unit: WeightUnit;
}

/** Progression of `exerciseId` over the timeframe, from the finished sessions (see the file comment). */
export function exerciseProgress(
  sessions: readonly ProgressSessionLike[],
  exerciseId: string,
  { timeframe, now, unit }: ExerciseProgressOptions,
): ExerciseProgress {
  const firstMonday = timeframeStart(timeframe, now);
  const weekCount = TIMEFRAME_WEEKS[timeframe] ?? TIMEFRAME_WEEKS["8weeks"];
  const weeks: ProgressWeek[] = Array.from({ length: weekCount }, (_, i) => {
    const start = new Date(firstMonday);
    start.setDate(start.getDate() + 7 * i);
    return { weekStart: start.toISOString(), value: 0, sets: 0 };
  });
  const weekIndex = new Map(weeks.map((week, i) => [new Date(week.weekStart).getTime(), i]));

  // Sessions of the period (started in one of its weeks) with their usable sets
  const entries: Array<{ started: Date; values: SetValues[] }> = [];
  for (const session of sessions) {
    const started = toTime(session.startedAt);
    if (Number.isNaN(started)) continue;
    const startedDate = new Date(started);
    if (!weekIndex.has(mondayOf(startedDate).getTime())) continue;
    const values = usableSets(session, exerciseId);
    if (values.length > 0) entries.push({ started: startedDate, values });
  }

  const metric = metricOf(entries.flatMap((entry) => entry.values));
  const best = new Map<number, number>();
  const oneRepMax = new Map<number, number>();
  const keepMax = (map: Map<number, number>, day: number, value: number) => {
    if (value > (map.get(day) ?? 0)) map.set(day, value);
  };

  for (const { started, values } of entries) {
    const day = dayStart(started).getTime();
    const week = weeks[weekIndex.get(mondayOf(started).getTime()) as number];
    for (const set of values) {
      if (metric === "weight") {
        const weight = convertWeight(set.weight, set.weightUnit, unit);
        if (weight <= 0) continue;
        keepMax(best, day, weight);
        if (set.reps > 0) {
          keepMax(oneRepMax, day, estimateOneRepMax(weight, set.reps));
          week.value += weight * set.reps;
          week.sets++;
        }
      } else if (metric === "reps") {
        if (set.reps <= 0) continue;
        keepMax(best, day, set.reps);
        week.value += set.reps;
        week.sets++;
      } else if (metric === "time") {
        if (set.seconds <= 0) continue;
        keepMax(best, day, set.seconds);
        week.value += set.seconds;
        week.sets++;
      }
    }
  }

  const toPoints = (map: Map<number, number>, rounding: (value: number) => number): ProgressPoint[] =>
    [...map.entries()].sort(([a], [b]) => a - b).map(([day, value]) => ({ date: new Date(day).toISOString(), value: rounding(value) }));

  return {
    metric,
    best: toPoints(best, metric === "weight" ? round1 : Math.round),
    oneRepMax: toPoints(oneRepMax, round1),
    weeks: weeks.map((week) => ({ ...week, value: Math.round(week.value) })),
    sessionCount: entries.length,
  };
}
