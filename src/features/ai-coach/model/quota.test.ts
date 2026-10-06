import { describe, expect, it } from "vitest";

import { AI_FREE_MESSAGES, AI_PREMIUM_MONTHLY_MESSAGES, AI_TRIAL_MESSAGES, messageAllowanceFor, remainingMessages, usageDay } from "./quota";

describe("AI coach allowance", () => {
  it("offers a free account its messages once, gives Premium members theirs each month, and does not count admins", () => {
    expect(messageAllowanceFor("free")).toEqual({ limit: AI_FREE_MESSAGES, period: "once" });
    expect(messageAllowanceFor("premium")).toEqual({ limit: AI_PREMIUM_MONTHLY_MESSAGES, period: "month" });
    expect(messageAllowanceFor("trial")).toEqual({ limit: AI_TRIAL_MESSAGES, period: "month", trial: true });
    expect(messageAllowanceFor("unlimited").limit).toBeNull();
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
