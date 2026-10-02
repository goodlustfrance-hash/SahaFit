import { cache } from "react";

import { COACH_GRANT_KEY_PREFIX, coachGrantOf } from "../model/coach-grant";
import { FREE_ACCESS, resolveAccess } from "../model/access";

import type { Access } from "../model/access";

import { prisma } from "@/shared/lib/prisma";

/**
 * The access of a member from the database (role, premium or coach plan given by an administrator, Stripe and store
 * subscriptions). Cached for the request: a page and its components ask once.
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
      storeSubscriptions: {
        select: { plan: true, status: true, currentPeriodEnd: true, cancelAtPeriodEnd: true, trialEnd: true, store: true, productId: true },
      },
      licenses: {
        where: { key: { startsWith: COACH_GRANT_KEY_PREFIX } },
        select: { key: true, features: true, validFrom: true, validUntil: true },
      },
    },
  });
  if (!user) return FREE_ACCESS;
  const subscriptions = [
    ...user.stripeSubscriptions.map((subscription) => ({ ...subscription, provider: "stripe" as const })),
    ...user.storeSubscriptions.map((subscription) => ({ ...subscription, provider: "store" as const })),
  ];
  const now = new Date();
  return resolveAccess({ ...user, subscriptions, coachGrant: coachGrantOf(user.licenses, now), now });
});

/** Premium features unlocked for this member. */
export async function hasPremium(userId: string | null | undefined): Promise<boolean> {
  return (await getAccess(userId)).premium;
}
