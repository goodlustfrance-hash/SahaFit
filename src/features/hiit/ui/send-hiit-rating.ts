import type { HiitRemoteRater, HiitRemoteRatingOutcome } from "../service/hiit-controller";

import { rateWorkoutSessionAction } from "@/features/workout-session/actions/rate-workout-session.action";

/**
 * Sends a pending feeling to the server copy of a session whose local copy the sync removed (update only):
 * - updated → "ok"; no such session for this account (deleted, or saved by another account) → "not_found";
 * - input the server will never accept (validation) → "not_found" too, so it is not sent again forever;
 * - signed out, offline, server error → "failed", sent again later (next page load, back online, new sign-in).
 */
export const sendHiitRating: HiitRemoteRater = async (sessionId, rating): Promise<HiitRemoteRatingOutcome> => {
  try {
    const result = await rateWorkoutSessionAction({ id: sessionId, rating });
    if (result?.data) return result.data.updated ? "ok" : "not_found";
    if (result?.validationErrors) return "not_found";
    return "failed";
  } catch {
    return "failed";
  }
};
