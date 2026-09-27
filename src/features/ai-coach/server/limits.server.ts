import { AI_MESSAGES_PER_MINUTE, dailyLimitFor } from "../model/quota";

import { prisma } from "@/shared/lib/prisma";
import { SlidingWindowLimiter } from "@/features/fridge/server/fridge-rate-limit";
import { hasPremiumAccess } from "@/features/admin/users/model/user-admin";

/** Burst limit per member, in the memory of the server instance (the daily allowance is the real limit, in the database) */
export const coachBurstLimiter = new SlidingWindowLimiter(AI_MESSAGES_PER_MINUTE, 60 * 1000);

/** Today's allowance of a member, from the database flags (not the session's, which says everyone is premium). */
export async function dailyLimitOf(userId: string): Promise<number | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, isPremium: true, premiumUntil: true } });
  return dailyLimitFor({ isAdmin: user?.role === "admin", isPremium: user ? hasPremiumAccess(user, new Date()) : false });
}
