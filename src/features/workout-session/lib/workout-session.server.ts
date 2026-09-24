import { canDeleteWorkoutSession, decideWorkoutSessionWrite, resolveDurationSeconds, toSetData } from "./workout-session-ownership";

import type { WorkoutSessionSyncInput } from "./workout-session-sync.schema";

import { prisma } from "@/shared/lib/prisma";

/**
 * Workout session storage for one authenticated user. `userId` must come from the server session
 * (server action context or API route session), never from the request body.
 */

export type WorkoutSessionErrorCode = "SESSION_NOT_FOUND" | "EXERCISES_NOT_FOUND";

export class WorkoutSessionError extends Error {
  constructor(
    readonly code: WorkoutSessionErrorCode,
    readonly details: string[] = [],
  ) {
    super(code);
  }
}

/** Creates or replaces a session of `userId`. A session id owned by someone else is answered as not found. */
export async function syncWorkoutSessionForUser(userId: string, session: WorkoutSessionSyncInput) {
  const exerciseIds = session.exercises.map((exercise) => exercise.id);
  const existingExercises = await prisma.exercise.findMany({ where: { id: { in: exerciseIds } }, select: { id: true } });
  const known = new Set(existingExercises.map((exercise) => exercise.id));
  const missing = exerciseIds.filter((id) => !known.has(id));
  if (missing.length > 0) throw new WorkoutSessionError("EXERCISES_NOT_FOUND", missing);

  const existing = await prisma.workoutSession.findUnique({ where: { id: session.id }, select: { userId: true } });
  const decision = decideWorkoutSessionWrite(existing, userId);
  if (decision === "not_found") throw new WorkoutSessionError("SESSION_NOT_FOUND");

  const fields = {
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    duration: resolveDurationSeconds(session),
    muscles: session.muscles,
    rating: session.rating,
    ratingComment: session.ratingComment,
  };
  const exercises = session.exercises.map((exercise) => ({
    order: exercise.order,
    exercise: { connect: { id: exercise.id } },
    sets: { create: exercise.sets.map((set) => toSetData(set)) },
  }));

  if (decision === "create") {
    return prisma.workoutSession.create({
      data: { id: session.id, user: { connect: { id: userId } }, ...fields, exercises: { create: exercises } },
    });
  }
  return prisma.workoutSession.update({
    where: { id: session.id },
    data: { ...fields, exercises: { deleteMany: {}, create: exercises } },
  });
}

export async function getWorkoutSessionsForUser(userId: string) {
  return prisma.workoutSession.findMany({
    where: { userId },
    include: {
      exercises: {
        include: {
          exercise: { include: { attributes: { include: { attributeName: true, attributeValue: true } } } },
          sets: true,
        },
      },
    },
    orderBy: { startedAt: "desc" },
  });
}

/** Deletes a session of `userId` (exercises and sets cascade). Returns false when it does not exist or is not theirs. */
export async function deleteWorkoutSessionForUser(userId: string, id: string): Promise<boolean> {
  const existing = await prisma.workoutSession.findUnique({ where: { id }, select: { userId: true } });
  if (!canDeleteWorkoutSession(existing, userId)) return false;
  // The owner is part of the filter too, so the delete can never reach another user's row
  const { count } = await prisma.workoutSession.deleteMany({ where: { id, userId } });
  return count > 0;
}

/**
 * Sets the feeling of a session of `userId` (1 to 5, or null to clear it). Update only: a session that is not on the
 * server is never created here (a workout the user deleted must not come back). False when it does not exist or is not theirs.
 */
export async function rateWorkoutSessionForUser(userId: string, id: string, rating: number | null): Promise<boolean> {
  // The owner is part of the filter, so the update can never reach another user's row
  const { count } = await prisma.workoutSession.updateMany({ where: { id, userId }, data: { rating } });
  return count > 0;
}
