import { describe, expect, it } from "vitest";

import { AI_FREE_MESSAGES, AI_PREMIUM_DAILY_MESSAGES, messageAllowanceFor, remainingMessages, usageDay } from "./quota";

describe("AI coach allowance", () => {
  it("offers a free account its messages once, gives Premium members theirs each day, and does not count admins", () => {
    expect(messageAllowanceFor({ isAdmin: false, isPremium: false })).toEqual({ limit: AI_FREE_MESSAGES, period: "once" });
    expect(messageAllowanceFor({ isAdmin: false, isPremium: true })).toEqual({ limit: AI_PREMIUM_DAILY_MESSAGES, period: "day" });
    expect(messageAllowanceFor({ isAdmin: true, isPremium: false }).limit).toBeNull();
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
