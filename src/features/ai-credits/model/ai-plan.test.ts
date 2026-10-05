import { describe, expect, it } from "vitest";

import { aiPlanOf, usageMonth } from "./ai-plan";

const sub = (status: string) => ({ plan: "premium_monthly" as const, status }) as never;

describe("aiPlanOf", () => {
  it("tells the AI allowance of each member", () => {
    expect(aiPlanOf({ premium: true, source: "admin", subscription: null })).toBe("unlimited");
    expect(aiPlanOf({ premium: false, source: null, subscription: null })).toBe("free");
    expect(aiPlanOf({ premium: true, source: "stripe", subscription: sub("active") })).toBe("premium");
    expect(aiPlanOf({ premium: true, source: "store", subscription: sub("trialing") })).toBe("trial");
    // Premium given by the admin is not a trial, even beside a trialing subscription
    expect(aiPlanOf({ premium: true, source: "grant", subscription: sub("trialing") })).toBe("premium");
  });

  it("starts the month on the 1st, UTC", () => {
    expect(usageMonth(new Date("2026-10-05T18:00:00Z")).toISOString()).toBe("2026-10-01T00:00:00.000Z");
  });
});
