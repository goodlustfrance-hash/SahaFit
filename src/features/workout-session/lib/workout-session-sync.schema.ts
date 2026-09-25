import { z } from "zod";
import { ExerciseAttributeValueEnum } from "@prisma/client";

import { workoutSessionStatuses } from "@/shared/lib/workout-session/types/workout-session";
import { ALL_WORKOUT_SET_TYPES, WORKOUT_SET_UNITS_TUPLE } from "@/shared/constants/workout-set-types";

/**
 * Values and units are written at their column index, and the local copy is JSON: a column filled out of order leaves a
 * hole read back as null ([null, 60] when the weight is typed and the reps left empty, [null, "lbs"] as soon as the unit
 * of the default WEIGHT column is picked). Rejecting null refused the whole session at every sync, so it never reached the
 * account (statistics of other devices, mobile app, leaderboard). An empty value is stored as 0 (no value for the
 * statistics) and a missing unit as kg, the unit the builder shows by default.
 */
const setValuesSchema = z.array(z.number().nullable()).transform((values) => values.map((value) => value ?? 0));
const setUnitsSchema = z.array(z.enum(WORKOUT_SET_UNITS_TUPLE).nullable()).transform((units) => units.map((unit) => unit ?? "kg"));

const workoutSetSchema = z.object({
  id: z.string().optional(),
  setIndex: z.number(),
  types: z.array(z.enum(ALL_WORKOUT_SET_TYPES)),
  valuesInt: setValuesSchema.optional(),
  valuesSec: setValuesSchema.optional(),
  units: setUnitsSchema.optional(),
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
