import { describe, expect, it } from "vitest";

import { monthlyRevenueCents } from "./revenue";
import { discountedCents, monthlyEquivalentCents, planFromLookupKey, PLAN_KEYS, PLANS, priceLookupKey, yearlySavingPercent } from "./plans";

describe("plans", () => {
  it("keeps the offers agreed: Premium 12.99 € / month or 89.99 € / year, coach 29.99 / 59.99 / 119.99 € a month", () => {
    expect(PLANS.premium_monthly).toMatchObject({ amountCents: 1299, interval: "month", trialDays: 7 });
    expect(PLANS.premium_yearly).toMatchObject({ amountCents: 8999, interval: "year", trialDays: 7 });
    expect(PLANS.coach_starter).toMatchObject({ amountCents: 2999, maxStudents: 5, studentDiscount: false, trialDays: 7 });
    expect(PLANS.coach_pro).toMatchObject({ amountCents: 5999, maxStudents: 30, studentDiscount: true });
    expect(PLANS.coach_elite).toMatchObject({ amountCents: 11999, maxStudents: null, studentDiscount: true });
  });

  it("finds the plan back from the Stripe lookup key, and nothing from another price", () => {
    for (const plan of PLAN_KEYS) expect(planFromLookupKey(priceLookupKey(plan))).toBe(plan);
    expect(planFromLookupKey("sahafit_gold")).toBeNull();
    expect(planFromLookupKey("other_premium_monthly")).toBeNull();
    expect(planFromLookupKey(null)).toBeNull();
  });

  it("shows the yearly saving and the monthly equivalent", () => {
    expect(yearlySavingPercent()).toBe(42);
    expect(yearlySavingPercent(1499, 8999)).toBe(50);
    expect(yearlySavingPercent(1000, 13000)).toBe(0);
    expect(monthlyEquivalentCents(PLANS.premium_yearly)).toBe(749);
    expect(monthlyEquivalentCents(PLANS.premium_monthly)).toBe(1299);
    expect(discountedCents(1299)).toBe(1039);
  });
});

describe("monthlyRevenueCents", () => {
  it("counts paying subscriptions only, a yearly price as a twelfth, the student discount taken off", () => {
    expect(
      monthlyRevenueCents([
        { plan: "premium_monthly", status: "active", discountPercent: null },
        { plan: "premium_yearly", status: "past_due", discountPercent: 20 },
        { plan: "coach_pro", status: "trialing", discountPercent: null },
        { plan: "coach_starter", status: "canceled", discountPercent: null },
        { plan: "unknown", status: "active", discountPercent: null },
      ]),
    ).toBe(Math.round(1299 + (8999 / 12) * 0.8));
  });

  it("counts each subscriber at the price they pay (an older price, after a price change)", () => {
    const prices = new Map([["price_old", { amountCents: 999, interval: "month" as const }]]);
    expect(
      monthlyRevenueCents(
        [
          { plan: "premium_monthly", status: "active", discountPercent: null, priceId: "price_old" },
          { plan: "premium_monthly", status: "active", discountPercent: null, priceId: "price_unknown" },
        ],
        prices,
      ),
    ).toBe(999 + 1299);
  });
});
