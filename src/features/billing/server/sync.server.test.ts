import { describe, expect, it, vi } from "vitest";

vi.mock("@/shared/lib/prisma", () => ({ prisma: {} }));

import { planOfSubscription } from "./sync.server";

import type Stripe from "stripe";

const subscription = (price: { lookup_key?: string | null; metadata?: Record<string, string> }, metadata: Record<string, string> = {}) =>
  ({
    id: "sub_1",
    metadata,
    items: { data: [{ price: { id: "price_1", lookup_key: null, metadata: {}, ...price } }] },
  }) as unknown as Stripe.Subscription;

describe("planOfSubscription", () => {
  it("reads the plan from the price lookup key, then the price metadata, then the checkout metadata", () => {
    expect(planOfSubscription(subscription({ lookup_key: "sahafit_coach_pro" }))).toBe("coach_pro");
    expect(planOfSubscription(subscription({ metadata: { sahafit_plan: "premium_yearly" } }))).toBe("premium_yearly");
    expect(planOfSubscription(subscription({}, { plan: "premium_monthly" }))).toBe("premium_monthly");
    expect(planOfSubscription(subscription({ lookup_key: "someone_else" }, { plan: "platinum" }))).toBeNull();
  });
});
