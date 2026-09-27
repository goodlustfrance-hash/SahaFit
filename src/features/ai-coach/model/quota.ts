/**
 * Daily allowance of the AI coach (each message is a paid call to Claude): enough for real coaching, not for using it
 * as a free general chatbot. Premium members get more, admins are not counted.
 */
export const AI_DAILY_MESSAGES = { member: 20, premium: 60 } as const;

/** Short burst limit per member, kept in memory: stops a runaway loop or a script between two database checks */
export const AI_MESSAGES_PER_MINUTE = 6;

export function dailyLimitFor({ isAdmin, isPremium }: { isAdmin: boolean; isPremium: boolean }): number | null {
  if (isAdmin) return null;
  return isPremium ? AI_DAILY_MESSAGES.premium : AI_DAILY_MESSAGES.member;
}

export function remainingMessages(limit: number | null, used: number): number | null {
  return limit === null ? null : Math.max(0, limit - used);
}

/** The usage row of a day: UTC midnight, stored in a DATE column. */
export function usageDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}
