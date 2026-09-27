import { describe, expect, it } from "vitest";

import { AI_DAILY_MESSAGES, dailyLimitFor, remainingMessages, usageDay } from "./quota";

describe("AI coach daily allowance", () => {
  it("counts members and premium members, not admins", () => {
    expect(dailyLimitFor({ isAdmin: false, isPremium: false })).toBe(AI_DAILY_MESSAGES.member);
    expect(dailyLimitFor({ isAdmin: false, isPremium: true })).toBe(AI_DAILY_MESSAGES.premium);
    expect(dailyLimitFor({ isAdmin: true, isPremium: false })).toBeNull();
  });

  it("never goes below zero and has no end without a limit", () => {
    expect(remainingMessages(20, 5)).toBe(15);
    expect(remainingMessages(20, 25)).toBe(0);
    expect(remainingMessages(null, 500)).toBeNull();
  });

  it("uses the UTC day", () => {
    expect(usageDay(new Date("2026-09-28T23:30:00-05:00")).toISOString()).toBe("2026-09-29T00:00:00.000Z");
    expect(usageDay(new Date("2026-09-28T00:10:00Z")).toISOString()).toBe("2026-09-28T00:00:00.000Z");
  });
});
