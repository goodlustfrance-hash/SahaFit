"use server";

import { getWorkoutSessionsForUser } from "../lib/workout-session.server";

import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";

/** Sessions of the signed-in user only. */
export const getWorkoutSessionsAction = authenticatedActionClient.action(async ({ ctx }) => {
  try {
    const sessions = await getWorkoutSessionsForUser(ctx.user.id);
    return { sessions };
  } catch (error) {
    console.error("Error fetching workout sessions:", error instanceof Error ? error.name : "unknown");
    throw new ActionError("Failed to fetch workout sessions");
  }
});
