"use server";

import { z } from "zod";

import { deleteWorkoutSessionForUser } from "../lib/workout-session.server";

import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";

const deleteWorkoutSessionSchema = z.object({
  id: z.string().min(1),
});

/**
 * Deletes a session of the signed-in user. Idempotent: a session that is not on the server (never synced, already
 * deleted, or owned by someone else) gives `deleted: false`, so the local copy can still be removed.
 */
export const deleteWorkoutSessionAction = authenticatedActionClient
  .schema(deleteWorkoutSessionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const deleted = await deleteWorkoutSessionForUser(ctx.user.id, parsedInput.id);
      return { success: true, deleted };
    } catch (error) {
      console.error("Error deleting workout session:", error instanceof Error ? error.name : "unknown");
      throw new ActionError("Failed to delete workout session");
    }
  });
