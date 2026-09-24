"use server";

import { z } from "zod";

import { rateWorkoutSessionForUser } from "../lib/workout-session.server";

import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";

const rateWorkoutSessionSchema = z.object({
  id: z.string().min(1).max(200),
  rating: z.number().int().min(1).max(5).nullable(),
});

/**
 * Sets or clears the feeling of a session of the signed-in user whose local copy is gone (uploaded and removed by the
 * sync): the HIIT module sends it here. Update only; `updated: false` when the session is not on the server (deleted, or
 * saved by another account), so the caller stops sending it.
 */
export const rateWorkoutSessionAction = authenticatedActionClient
  .schema(rateWorkoutSessionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const updated = await rateWorkoutSessionForUser(ctx.user.id, parsedInput.id, parsedInput.rating);
      return { success: true, updated };
    } catch (error) {
      console.error("Error rating workout session:", error instanceof Error ? error.name : "unknown");
      throw new ActionError("Failed to rate workout session");
    }
  });
