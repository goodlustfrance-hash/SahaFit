import { allowanceFrom, FREE_FRIDGE_USES, FRIDGE_CREDIT_COST } from "../model/fridge-quota";

import type { FridgeAllowance, FridgeUseKind } from "../model/fridge-quota";

import { prisma } from "@/shared/lib/prisma";
import { hasPremium } from "@/features/billing/server/access.server";
import { creditBalance, refundCredits, spendCredits } from "@/features/ai-credits/server/credits.server";

/**
 * Free allowance of "What's in my fridge", counted in the fridge_usage table. A use is reserved before the call to
 * Claude (one conditional UPDATE, so two requests at the same time cannot both take the last one) and given back when
 * the call fails. Once the free uses are taken, bought AI credits pay for each use (FRIDGE_CREDIT_COST).
 */

/** Admins and Premium members (given by an administrator or paid, read from the database) are not counted. */
async function isUnlimited(userId: string): Promise<boolean> {
  return hasPremium(userId);
}

async function readAllowance(userId: string, unlimited: boolean): Promise<FridgeAllowance> {
  const [used, credits] = await Promise.all([
    prisma.fridgeUsage.findUnique({ where: { userId }, select: { analyses: true, menus: true } }),
    unlimited ? 0 : creditBalance(userId),
  ]);
  return allowanceFrom(used, unlimited, credits);
}

export async function getFridgeAllowance(userId: string): Promise<FridgeAllowance> {
  return readAllowance(userId, await isUnlimited(userId));
}

export interface FridgeReservation {
  ok: boolean;
  allowance: FridgeAllowance;
  /** What paid for the use: a free one, or bought credits (given back the same way when the call fails). */
  paidWith: "free" | "credits" | null;
}

/** Takes one use of `kind`: a free one, else FRIDGE_CREDIT_COST credits; ok false (nothing taken) when neither is left. */
export async function reserveFridgeUse(userId: string, kind: FridgeUseKind): Promise<FridgeReservation> {
  const unlimited = await isUnlimited(userId);
  if (unlimited) return { ok: true, allowance: allowanceFrom(null, true), paidWith: "free" };

  await prisma.fridgeUsage.upsert({ where: { userId }, create: { userId }, update: {} });
  const { count } = await prisma.fridgeUsage.updateMany({
    where: { userId, [kind]: { lt: FREE_FRIDGE_USES[kind] } },
    data: { [kind]: { increment: 1 } },
  });
  const paidWith = count === 1 ? "free" : (await spendCredits(userId, FRIDGE_CREDIT_COST)) ? "credits" : null;
  return { ok: paidWith !== null, allowance: await readAllowance(userId, false), paidWith };
}

/** Gives back a use taken for a call that failed (the user got nothing for it), where it came from. */
export async function refundFridgeUse(userId: string, kind: FridgeUseKind, paidWith: FridgeReservation["paidWith"] = "free"): Promise<FridgeAllowance> {
  const unlimited = await isUnlimited(userId);
  if (!unlimited && paidWith === "credits") await refundCredits(userId, FRIDGE_CREDIT_COST);
  else if (!unlimited) {
    await prisma.fridgeUsage.updateMany({ where: { userId, [kind]: { gt: 0 } }, data: { [kind]: { decrement: 1 } } });
  }
  return readAllowance(userId, unlimited);
}
