import { allowanceFrom, FREE_FRIDGE_USES, FRIDGE_CREDIT_COST, PREMIUM_FRIDGE_MONTHLY_USES, TRIAL_FRIDGE_USES } from "../model/fridge-quota";

import type { AiPlan } from "@/features/ai-credits/model/ai-plan";
import type { FridgeAllowance, FridgeUseKind } from "../model/fridge-quota";

import { prisma } from "@/shared/lib/prisma";
import { getAccess } from "@/features/billing/server/access.server";
import { creditBalance, refundCredits, spendCredits } from "@/features/ai-credits/server/credits.server";
import { aiPlanOf, allowanceStart } from "@/features/ai-credits/model/ai-plan";
import { usageDay } from "@/features/ai-coach/model/quota";

/**
 * Allowance of "What's in my fridge". The uses a free account is offered once are counted in the fridge_usage table;
 * a Premium member's uses of the month in ai_usage_days (chefUses, one row a day). A use is reserved before the call to
 * Claude (one conditional UPDATE, so two requests at the same time cannot both take the last one) and given back when
 * the call fails. Once those are taken, bought AI credits pay for each use (FRIDGE_CREDIT_COST).
 */

/** The member's plan, read from the database (Premium given or paid, trial, admin), never from the session. */
async function planOf(userId: string): Promise<AiPlan> {
  return aiPlanOf(await getAccess(userId));
}

/** Uses of the month a Premium member may make (fewer during the trial), null without such an allowance. */
const monthlyLimitOf = (plan: AiPlan): number | null =>
  plan === "premium" ? PREMIUM_FRIDGE_MONTHLY_USES : plan === "trial" ? TRIAL_FRIDGE_USES : null;

/** The first day counted: the 1st, or during the trial its window, never before the trial (allowanceStart). */
async function countedSince(userId: string, plan: AiPlan, now: Date): Promise<Date> {
  if (plan !== "trial") return allowanceStart(plan, now);
  return allowanceStart(plan, now, (await getAccess(userId)).subscription?.trialEnd ?? null);
}

/** Premium uses of the month (of the trial's window during the trial): before today (they no longer change) and today. */
async function monthlyUses(userId: string, plan: AiPlan, now: Date): Promise<{ before: number; today: number }> {
  const since = await countedSince(userId, plan, now);
  const [before, today] = await Promise.all([
    prisma.aiUsageDay.aggregate({
      where: { userId, day: { gte: since, lt: usageDay(now) } },
      _sum: { chefUses: true },
    }),
    prisma.aiUsageDay.findUnique({ where: { userId_day: { userId, day: usageDay(now) } }, select: { chefUses: true } }),
  ]);
  return { before: before._sum.chefUses ?? 0, today: today?.chefUses ?? 0 };
}

async function readAllowance(userId: string, plan: AiPlan, now = new Date()): Promise<FridgeAllowance> {
  const unlimited = plan === "unlimited";
  const limit = monthlyLimitOf(plan);
  const [used, credits, month] = await Promise.all([
    prisma.fridgeUsage.findUnique({ where: { userId }, select: { analyses: true, menus: true } }),
    unlimited ? 0 : creditBalance(userId),
    limit === null ? null : monthlyUses(userId, plan, now),
  ]);
  return allowanceFrom(used, unlimited, credits, limit === null || !month ? null : { used: month.before + month.today, limit });
}

export async function getFridgeAllowance(userId: string): Promise<FridgeAllowance> {
  return readAllowance(userId, await planOf(userId));
}

export interface FridgeReservation {
  ok: boolean;
  allowance: FridgeAllowance;
  /** What paid for the use: Premium's of the month, a free one, or bought credits (given back the same way on failure). */
  paidWith: "monthly" | "free" | "credits" | null;
  /** The usage row a use of the month was taken from: a refund goes back to it, even after midnight */
  day: Date;
}

const giveBackMonthlyUse = (userId: string, day: Date) =>
  prisma.aiUsageDay.updateMany({ where: { userId, day, chefUses: { gt: 0 } }, data: { chefUses: { decrement: 1 } } });

/**
 * One Premium use of the month, if the days before (of the month) and today leave one. A request still counting on the
 * day before, around midnight, could take one too: the month is read again and this use given back when it went over.
 */
async function takeMonthlyUse(userId: string, plan: AiPlan, limit: number, now: Date): Promise<boolean> {
  const day = usageDay(now);
  const { before } = await monthlyUses(userId, plan, now);
  const cap = limit - before;
  if (cap <= 0) return false;
  await prisma.aiUsageDay.upsert({ where: { userId_day: { userId, day } }, create: { userId, day }, update: {} });
  const { count } = await prisma.aiUsageDay.updateMany({ where: { userId, day, chefUses: { lt: cap } }, data: { chefUses: { increment: 1 } } });
  if (count !== 1) return false;
  const after = await monthlyUses(userId, plan, now);
  if (after.before + after.today <= limit) return true;
  await giveBackMonthlyUse(userId, day);
  return false;
}

/** One of the uses of `kind` the account is offered once. */
async function takeFreeUse(userId: string, kind: FridgeUseKind): Promise<boolean> {
  await prisma.fridgeUsage.upsert({ where: { userId }, create: { userId }, update: {} });
  const { count } = await prisma.fridgeUsage.updateMany({
    where: { userId, [kind]: { lt: FREE_FRIDGE_USES[kind] } },
    data: { [kind]: { increment: 1 } },
  });
  return count === 1;
}

/**
 * Takes one use of `kind`: Premium's of the month, else one offered with the account, else FRIDGE_CREDIT_COST credits;
 * ok false (nothing taken) when none is left.
 */
export async function reserveFridgeUse(userId: string, kind: FridgeUseKind): Promise<FridgeReservation> {
  const plan = await planOf(userId);
  const now = new Date();
  if (plan === "unlimited") return { ok: true, allowance: allowanceFrom(null, true), paidWith: "free", day: usageDay(now) };

  const limit = monthlyLimitOf(plan);
  let paidWith: FridgeReservation["paidWith"] = null;
  if (limit !== null && (await takeMonthlyUse(userId, plan, limit, now))) paidWith = "monthly";
  else if (await takeFreeUse(userId, kind)) paidWith = "free";
  else if (await spendCredits(userId, FRIDGE_CREDIT_COST)) paidWith = "credits";
  return { ok: paidWith !== null, allowance: await readAllowance(userId, plan, now), paidWith, day: usageDay(now) };
}

/**
 * Gives back a use taken for a call that failed (the user got nothing for it), where it came from: a use of the month
 * to the day it was taken on (`day`, from the reservation), even when the call ended after midnight.
 */
export async function refundFridgeUse(
  userId: string,
  kind: FridgeUseKind,
  paidWith: FridgeReservation["paidWith"] = "free",
  day: Date = usageDay(new Date()),
): Promise<FridgeAllowance> {
  const plan = await planOf(userId);
  if (plan !== "unlimited") {
    if (paidWith === "credits") await refundCredits(userId, FRIDGE_CREDIT_COST);
    else if (paidWith === "monthly") await giveBackMonthlyUse(userId, day);
    else if (paidWith === "free") {
      await prisma.fridgeUsage.updateMany({ where: { userId, [kind]: { gt: 0 } }, data: { [kind]: { decrement: 1 } } });
    }
  }
  return readAllowance(userId, plan);
}
