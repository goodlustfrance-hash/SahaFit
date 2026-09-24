/**
 * Builds the WorkoutSession saved in history (local first, then synced) from a finished HIIT run.
 *
 * - id: the run id ("hiit-…"): the server keeps the client id as the primary key, so history recognises HIIT sessions.
 * - duration: active seconds (pauses and the prepare countdown excluded); startedAt: the Start tap; endedAt: the run end.
 * - exercises: one entry per exercise of the database, in the order it was first lived. A move without an exercise id is
 *   never sent: the server would reject the whole session (EXERCISES_NOT_FOUND) at every sync, forever.
 * - sets: one TIME set per pass over a work interval of at least 1 s, with the time really done (minutes in valuesInt,
 *   seconds 0–59 in valuesSec, the app's TIME encoding); completed only when the whole interval was done.
 * Rest intervals are not sets. Nothing is invented: no reps, no weight.
 */
import { catalogEntry } from "./session";

import type { WorkoutSession } from "@/shared/lib/workout-session/types/workout-session";
import type { WorkoutSessionExercise, WorkoutSet } from "@/features/workout-session/types/workout-set";
import type { CompiledPlan, HiitRun, HiitSummary, MoveSetSummary } from "./types";

/** A work pass shorter than this is not a set (and a session with less effort is not saved at all). */
export const MIN_SAVED_EFFORT_MS = 1000;

/**
 * The saved session: a WorkoutSession whose feeling is an integer 1–5, or null when there is none. The field is always
 * written: the sync sends the local object as is, and the server update only clears a stored feeling when it receives
 * null (a missing field leaves the old value in place).
 */
export type HiitWorkoutSession = WorkoutSession & { rating: number | null };

/**
 * The exercise fields the history list, the statistics and the sync read. The other fields of ExerciseWithAttributes
 * (description, introduction, dates) are not known offline and are not invented: the object is cast, as bag-rounds does.
 */
interface HiitSessionExercise {
  id: string;
  order: number;
  name: string;
  nameEn: string;
  attributes: [];
  sets: WorkoutSet[];
}

function timeSet(exerciseId: string, setIndex: number, set: MoveSetSummary): WorkoutSet {
  const seconds = Math.round(set.doneMs / 1000);
  return {
    id: `${exerciseId}-set-${setIndex}`,
    setIndex,
    types: ["TIME"],
    valuesInt: [Math.floor(seconds / 60)],
    valuesSec: [seconds % 60],
    units: [],
    completed: set.doneMs === set.plannedMs,
  };
}

const toIso = (ms: number) => new Date(ms).toISOString();
/** A wall time Date can represent (toISOString throws a RangeError beyond ±8.64e15 ms). */
const isDateMs = (ms: number) => Number.isFinite(ms) && ms > 0 && ms <= 8.64e15;

/**
 * The session to save, or null when there is nothing to save (less than 1 s of effort, or unusable times).
 * `_plan` is part of the signature for symmetry with the other model functions; the summary already carries the plan data.
 */
export function buildWorkoutSession(run: HiitRun, _plan: CompiledPlan, summary: HiitSummary, now: number): HiitWorkoutSession | null {
  if (!(summary.effortMs >= MIN_SAVED_EFFORT_MS)) return null;
  const endedAt = run.endedAt ?? now;
  if (!isDateMs(run.startedAt) || !isDateMs(endedAt)) return null;

  // Two moves backed by the same exercise are merged: one entry per exercise, like a strength session
  const byExercise = new Map<string, HiitSessionExercise>();
  for (const move of summary.perMove) {
    const entry = catalogEntry(run, move.move);
    const exerciseId = entry?.exerciseId;
    if (!entry || !exerciseId) continue;
    const sets = move.sets.filter((set) => Number.isFinite(set.doneMs) && set.doneMs >= MIN_SAVED_EFFORT_MS);
    if (sets.length === 0) continue;
    const exercise = byExercise.get(exerciseId) ?? {
      id: exerciseId,
      order: byExercise.size,
      name: entry.nameFr,
      nameEn: entry.nameEn,
      attributes: [],
      sets: [],
    };
    for (const set of sets) exercise.sets.push(timeSet(exerciseId, exercise.sets.length, set));
    byExercise.set(exerciseId, exercise);
  }

  const activeSeconds = Math.round(summary.activeMs / 1000);
  const session: HiitWorkoutSession = {
    id: run.id,
    userId: "local",
    status: "completed",
    startedAt: toIso(run.startedAt),
    endedAt: toIso(Math.max(run.startedAt, endedAt)),
    duration: Number.isFinite(activeSeconds) && activeSeconds > 0 ? activeSeconds : 0,
    // No muscle data offline (the catalog snapshot has none): an empty list, never a guess
    muscles: [],
    exercises: [...byExercise.values()] as unknown as WorkoutSessionExercise[],
    rating: run.rating !== null && Number.isInteger(run.rating) && run.rating >= 1 && run.rating <= 5 ? run.rating : null,
  };
  return session;
}
