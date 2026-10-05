import type { Access } from "@/features/billing/model/access";

/**
 * What a member's AI use is counted against: nothing (admins), the Premium allowance of the month, a smaller one during
 * the free trial (a trial that is cancelled must not cost more than it can bring), or what a free account is offered
 * once. Beyond it, bought AI credits pay.
 */
export type AiPlan = "unlimited" | "premium" | "trial" | "free";

export function aiPlanOf(access: Pick<Access, "premium" | "source" | "subscription">): AiPlan {
  if (access.source === "admin") return "unlimited";
  if (!access.premium) return "free";
  const paid = access.source === "stripe" || access.source === "store";
  return paid && access.subscription?.status === "trialing" ? "trial" : "premium";
}

/** The first day of the month (UTC): Premium allowances start again on the 1st. */
export function usageMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}
