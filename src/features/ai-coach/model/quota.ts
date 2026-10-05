/**
 * Allowance of the AI coach (each message is a paid call to Claude). A free account gets messages offered once, which
 * never refill; a Premium member gets a number of messages each day; admins are not counted. Beyond it, AI credits.
 */
export const AI_FREE_MESSAGES = 20;
export const AI_PREMIUM_DAILY_MESSAGES = 60;

/** limit null: not counted. period "once": offered once with the account; "day": again every day (UTC). */
export interface MessageAllowance {
  limit: number | null;
  period: "once" | "day";
}

/** Short burst limit per member, kept in memory: stops a runaway loop or a script between two database checks */
export const AI_MESSAGES_PER_MINUTE = 6;

export function messageAllowanceFor({ isAdmin, isPremium }: { isAdmin: boolean; isPremium: boolean }): MessageAllowance {
  if (isAdmin) return { limit: null, period: "day" };
  return isPremium ? { limit: AI_PREMIUM_DAILY_MESSAGES, period: "day" } : { limit: AI_FREE_MESSAGES, period: "once" };
}

export function remainingMessages(limit: number | null, used: number): number | null {
  return limit === null ? null : Math.max(0, limit - used);
}

/** The usage row of a day: UTC midnight, stored in a DATE column. */
export function usageDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}
