import { z } from "zod";
import { ExerciseAttributeValueEnum } from "@prisma/client";

import { workoutSessionStatuses } from "@/shared/lib/workout-session/types/workout-session";
import { ALL_WORKOUT_SET_TYPES, WORKOUT_SET_UNITS_TUPLE } from "@/shared/constants/workout-set-types";

const workoutSetSchema = z.object({
  id: z.string().optional(),
  setIndex: z.number(),
  types: z.array(z.enum(ALL_WORKOUT_SET_TYPES)),
  valuesInt: z.array(z.number()).optional(),
  valuesSec: z.array(z.number()).optional(),
  units: z.array(z.enum(WORKOUT_SET_UNITS_TUPLE)).optional(),
  completed: z.boolean(),
});

const workoutSessionExerciseSchema = z.object({
  id: z.string(),
  order: z.number(),
  sets: z.array(workoutSetSchema),
});

export const workoutSessionSyncSchema = z.object({
  id: z.string().min(1),
  /** Ignored: the owner is always the signed-in user. Kept optional so existing clients keep working. */
  userId: z.string().optional(),
  startedAt: z.string(),
  endedAt: z.string().optional(),
  /** Seconds. When missing or 0, the server derives it from startedAt and endedAt. */
  duration: z.number().min(0).nullable().optional(),
  exercises: z.array(workoutSessionExerciseSchema),
  status: z.enum(workoutSessionStatuses),
  muscles: z.array(z.nativeEnum(ExerciseAttributeValueEnum)),
  rating: z.number().min(1).max(5).nullable().optional(),
  ratingComment: z.string().nullable().optional(),
});

export type WorkoutSessionSyncInput = z.infer<typeof workoutSessionSyncSchema>;

export const syncWorkoutSessionSchema = z.object({ session: workoutSessionSyncSchema });
