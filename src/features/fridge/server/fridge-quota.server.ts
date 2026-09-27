import { allowanceFrom, FREE_FRIDGE_USES } from "../model/fridge-quota";

import type { FridgeAllowance, FridgeUseKind } from "../model/fridge-quota";

import { prisma } from "@/shared/lib/prisma";
import { hasPremiumAccess } from "@/features/admin/users/model/user-admin";

/**
 * Free allowance of "What's in my fridge", counted in the fridge_usage table. A use is reserved before the call to
 * Claude (one conditional UPDATE, so two requests at the same time cannot both take the last one) and given back when
 * the call fails.
 */

/** Admins and premium members (the database flag and its end date, not the session's) are not counted. */
async function isUnlimited(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, isPremium: true, premiumUntil: true } });
  return user?.role === "admin" || (user ? hasPremiumAccess(user, new Date()) : false);
}

async function readAllowance(userId: string, unlimited: boolean): Promise<FridgeAllowance> {
  const used = await prisma.fridgeUsage.findUnique({ where: { userId }, select: { analyses: true, menus: true } });
  return allowanceFrom(used, unlimited);
}

export async function getFridgeAllowance(userId: string): Promise<FridgeAllowance> {
  return readAllowance(userId, await isUnlimited(userId));
}

/** Takes one use of `kind`; ok false (nothing taken) when the free allowance is used up. */
export async function reserveFridgeUse(userId: string, kind: FridgeUseKind): Promise<{ ok: boolean; allowance: FridgeAllowance }> {
  const unlimited = await isUnlimited(userId);
  if (unlimited) return { ok: true, allowance: allowanceFrom(null, true) };

  await prisma.fridgeUsage.upsert({ where: { userId }, create: { userId }, update: {} });
  const { count } = await prisma.fridgeUsage.updateMany({
    where: { userId, [kind]: { lt: FREE_FRIDGE_USES[kind] } },
    data: { [kind]: { increment: 1 } },
  });
  return { ok: count === 1, allowance: await readAllowance(userId, false) };
}

/** Gives back a use taken for a call that failed (the user got nothing for it). */
export async function refundFridgeUse(userId: string, kind: FridgeUseKind): Promise<FridgeAllowance> {
  const unlimited = await isUnlimited(userId);
  if (!unlimited) {
    await prisma.fridgeUsage.updateMany({ where: { userId, [kind]: { gt: 0 } }, data: { [kind]: { decrement: 1 } } });
  }
  return readAllowance(userId, unlimited);
}
