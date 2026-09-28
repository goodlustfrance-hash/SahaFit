import { cache } from "react";

import { FREE_ACCESS, resolveAccess } from "../model/access";

import type { Access } from "../model/access";

import { prisma } from "@/shared/lib/prisma";

/**
 * The access of a member from the database (role, premium given by an administrator, Stripe subscriptions). Cached
 * for the request: a page and its components ask once.
 */
export const getAccess = cache(async (userId: string | null | undefined): Promise<Access> => {
  if (!userId) return FREE_ACCESS;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      role: true,
      isPremium: true,
      premiumUntil: true,
      stripeSubscriptions: { select: { plan: true, status: true, currentPeriodEnd: true, cancelAtPeriodEnd: true, trialEnd: true } },
    },
  });
  if (!user) return FREE_ACCESS;
  return resolveAccess({ ...user, subscriptions: user.stripeSubscriptions, now: new Date() });
});

/** Premium features unlocked for this member. */
export async function hasPremium(userId: string | null | undefined): Promise<boolean> {
  return (await getAccess(userId)).premium;
}
