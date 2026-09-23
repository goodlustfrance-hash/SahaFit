/**
 * Pure rules for writing workout sessions on behalf of the signed-in user.
 * The user id always comes from the server session, never from the request body.
 */

/** Longest duration accepted when it is derived from the start and end times (seconds). */
export const MAX_DERIVED_DURATION_S = 24 * 60 * 60;

export type WorkoutSessionWrite = "create" | "update" | "not_found";

/**
 * A session id that already belongs to another user is answered as "not found": the row is never modified and the
 * caller learns nothing about it.
 */
export function decideWorkoutSessionWrite(existing: { userId: string } | null, userId: string): WorkoutSessionWrite {
  if (!existing) return "create";
  return existing.userId === userId ? "update" : "not_found";
}

/** Only the owner can delete a session; any other case is "not found". */
export function canDeleteWorkoutSession(existing: { userId: string } | null, userId: string): boolean {
  return existing !== null && existing.userId === userId;
}

/**
 * Duration in whole seconds: the value sent by the client when it is a positive number, otherwise the time between
 * startedAt and endedAt (when both are valid, in order and under MAX_DERIVED_DURATION_S), otherwise null.
 */
export function resolveDurationSeconds(session: { duration?: number | null; startedAt: string; endedAt?: string | null }): number | null {
  if (typeof session.duration === "number" && Number.isFinite(session.duration) && session.duration > 0) {
    return Math.round(session.duration);
  }
  if (!session.endedAt) return null;
  const seconds = (Date.parse(session.endedAt) - Date.parse(session.startedAt)) / 1000;
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > MAX_DERIVED_DURATION_S) return null;
  return Math.round(seconds);
}

interface SetInput<T extends string, U extends string> {
  id?: string;
  setIndex: number;
  types: T[];
  valuesInt?: number[];
  valuesSec?: number[];
  units?: U[];
  completed: boolean;
}

/**
 * Columns written for one set. The client-side set id (e.g. "<exerciseId>-set-1") is deliberately dropped: sets are
 * recreated on every sync and get their own database id, so two sessions can never collide on a set primary key.
 */
export function toSetData<T extends string, U extends string>(set: SetInput<T, U>) {
  return {
    setIndex: set.setIndex,
    types: set.types,
    valuesInt: set.valuesInt,
    valuesSec: set.valuesSec,
    units: set.units,
    completed: set.completed,
    type: set.types.length > 0 ? set.types[0] : ("NA" as const),
  };
}
