import { AI_MESSAGES_PER_MINUTE, messageAllowanceFor } from "../model/quota";

import type { MessageAllowance } from "../model/quota";

import { SlidingWindowLimiter } from "@/features/fridge/server/fridge-rate-limit";
import { getAccess } from "@/features/billing/server/access.server";

/** Burst limit per member, in the memory of the server instance (the daily allowance is the real limit, in the database) */
export const coachBurstLimiter = new SlidingWindowLimiter(AI_MESSAGES_PER_MINUTE, 60 * 1000);

/** The allowance of a member, from their access in the database (Premium given or paid; never the session's). */
export async function messageAllowanceOf(userId: string): Promise<MessageAllowance> {
  const access = await getAccess(userId);
  return messageAllowanceFor({ isAdmin: access.source === "admin", isPremium: access.premium });
}
