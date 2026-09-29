import { describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  stripeSubscription: { deleteMany: vi.fn(), create: vi.fn(), update: vi.fn() },
  user: { findUnique: vi.fn(), updateMany: vi.fn() },
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma }));

import { planOfSubscription, syncCustomer } from "./sync.server";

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

describe("syncCustomer", () => {
  const stripeListing = (list: () => AsyncIterable<unknown>) => ({ subscriptions: { list } }) as unknown as Stripe;

  it("forgets a customer the current key does not know (a test purchase after the switch to live payments)", async () => {
    const stripe = stripeListing(() => ({
      // eslint-disable-next-line require-yield
      async *[Symbol.asyncIterator]() {
        throw Object.assign(new Error("No such customer: 'cus_test'"), { type: "StripeInvalidRequestError", code: "resource_missing", statusCode: 400 });
      },
    }));
    await expect(syncCustomer(stripe, "cus_test")).resolves.toEqual({ saved: [], forgotten: true });
    expect(prisma.stripeSubscription.deleteMany).toHaveBeenCalledWith({ where: { customerId: "cus_test" } });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({ where: { stripeCustomerId: "cus_test" }, data: { stripeCustomerId: null } });
  });

  it("keeps the customer on any other Stripe failure", async () => {
    prisma.stripeSubscription.deleteMany.mockClear();
    const stripe = stripeListing(() => ({
      // eslint-disable-next-line require-yield
      async *[Symbol.asyncIterator]() {
        throw Object.assign(new Error("Stripe is down"), { type: "StripeAPIError", statusCode: 500 });
      },
    }));
    await expect(syncCustomer(stripe, "cus_live")).rejects.toThrow("Stripe is down");
    expect(prisma.stripeSubscription.deleteMany).not.toHaveBeenCalled();
  });
});
