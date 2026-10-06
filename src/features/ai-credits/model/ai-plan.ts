import type { Access } from "@/features/billing/model/access";

/**
 * What a member's AI use is counted against: nothing (admins), the Premium allowance of the month, a smaller one during
 * the free trial (a trial that is cancelled must not cost more than it can bring), or what a free account is offered
 * once. Beyond it, bought AI credits pay.
 */
export type AiPlan = "unlimited" | "premium" | "trial" | "free";

export function aiPlanOf(access: Pick<Access, "premium" | "source" | "trialOnly">): AiPlan {
  if (access.source === "admin") return "unlimited";
  if (!access.premium) return "free";
  // Decided by resolveAccess, which sees the subscriptions and what an administrator gave together
  return access.trialOnly ? "trial" : "premium";
}

/** The first day of the month (UTC): Premium allowances start again on the 1st. */
export function usageMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * The trial's AI use is counted over these last days instead of from the 1st, so that a trial across two months gets
 * its allowance once: the longest trial (7 days) and the retries of its first payment fit in it.
 */
export const TRIAL_USAGE_WINDOW_DAYS = 45;

/** The longest free trial the admin can set: what came before a trial's end minus this was not the trial. */
const LONGEST_TRIAL_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The first day (UTC) counted in an allowance of the month: the 1st, or for the trial the start of its window, never
 * before the trial itself could have started (`trialEnd` known: a Premium used before the trial does not count).
 */
export function allowanceStart(plan: AiPlan, now: Date, trialEnd?: Date | null): Date {
  if (plan !== "trial") return usageMonth(now);
  const windowStart = now.getTime() - TRIAL_USAGE_WINDOW_DAYS * DAY_MS;
  const trialStart = trialEnd ? trialEnd.getTime() - LONGEST_TRIAL_DAYS * DAY_MS : -Infinity;
  const start = new Date(Math.max(windowStart, trialStart));
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
}
