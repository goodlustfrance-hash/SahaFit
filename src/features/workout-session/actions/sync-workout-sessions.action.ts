"use server";

import { syncWorkoutSessionForUser, WorkoutSessionError } from "../lib/workout-session.server";
import { syncWorkoutSessionSchema } from "../lib/workout-session-sync.schema";

import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";

/** Saves a session for the signed-in user. The userId sent by the client is ignored. */
export const syncWorkoutSessionAction = authenticatedActionClient.schema(syncWorkoutSessionSchema).action(async ({ parsedInput, ctx }) => {
  try {
    const result = await syncWorkoutSessionForUser(ctx.user.id, parsedInput.session);
    return { data: result };
  } catch (error) {
    if (error instanceof WorkoutSessionError) {
      if (error.code === "EXERCISES_NOT_FOUND") throw new ActionError(`Exercises not found: ${error.details.join(", ")}`);
      throw new ActionError("Session not found");
    }
    console.error("Error syncing workout session:", error instanceof Error ? error.name : "unknown");
    throw new ActionError("Failed to sync workout session");
  }
});
