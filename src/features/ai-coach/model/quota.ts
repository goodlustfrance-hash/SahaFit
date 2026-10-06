import type { AiPlan } from "@/features/ai-credits/model/ai-plan";

/**
 * Allowance of the AI coach (each message is a paid call to Claude), set so that a subscription always brings more than
 * its messages cost: a free account gets messages offered once, which never refill; a Premium member a number of
 * messages each month (fewer during the free trial); admins are not counted. Beyond it, AI credits pay.
 */
export const AI_FREE_MESSAGES = 20;
export const AI_PREMIUM_MONTHLY_MESSAGES = 100;
export const AI_TRIAL_MESSAGES = 30;

/**
 * limit null: not counted. period "once": offered once with the account; "month": again from the 1st (UTC), or for
 * the trial (`trial`) over its last days only (ai-plan.ts, allowanceStart).
 */
export interface MessageAllowance {
  limit: number | null;
  period: "once" | "month";
  trial?: boolean;
  /** The end of the trial, when known: its count never starts before the trial (allowanceStart) */
  trialEnd?: Date | null;
}

/** Short burst limit per member, kept in memory: stops a runaway loop or a script between two database checks */
export const AI_MESSAGES_PER_MINUTE = 6;

export function messageAllowanceFor(plan: AiPlan): MessageAllowance {
  if (plan === "unlimited") return { limit: null, period: "month" };
  if (plan === "premium") return { limit: AI_PREMIUM_MONTHLY_MESSAGES, period: "month" };
  if (plan === "trial") return { limit: AI_TRIAL_MESSAGES, period: "month", trial: true };
  return { limit: AI_FREE_MESSAGES, period: "once" };
}

export function remainingMessages(limit: number | null, used: number): number | null {
  return limit === null ? null : Math.max(0, limit - used);
}

/** The usage row of a day: UTC midnight, stored in a DATE column. */
export function usageDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}
