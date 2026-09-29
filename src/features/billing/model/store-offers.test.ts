import { describe, expect, it } from "vitest";

import { storeOffersFrom, storeTrialDays, storeYearlySavingPercent } from "./store-offers";

const pkg = (identifier: string, price: number, extra: Record<string, unknown> = {}) => ({
  identifier: `$rc_${identifier}`,
  product: { identifier, price, priceString: `${price.toFixed(2).replace(".", ",")} €`, ...extra },
});

describe("store offers (RevenueCat packages)", () => {
  it("keeps one offer per SahaFit plan, with the store's price", () => {
    const offers = storeOffersFrom([
      pkg("sahafit_premium_monthly:monthly", 14.99),
      pkg("sahafit_premium_yearly:yearly", 119.99),
      pkg("sahafit_premium_monthly:promo", 9.99),
      pkg("another_app_coins", 1.99),
    ]);
    expect(Object.keys(offers)).toEqual(["premium_monthly", "premium_yearly"]);
    expect(offers.premium_monthly).toMatchObject({ plan: "premium_monthly", price: 14.99, priceString: "14,99 €", trialDays: 0 });
    expect(storeYearlySavingPercent(offers)).toBe(33);
    expect(storeYearlySavingPercent({})).toBe(0);
  });

  it("reads the free trial of Google Play (free phase) and of the App Store (free introductory offer)", () => {
    expect(storeTrialDays({ identifier: "x", price: 1, priceString: "", defaultOption: { freePhase: { billingPeriod: { unit: "DAY", value: 3 } } } })).toBe(3);
    expect(storeTrialDays({ identifier: "x", price: 1, priceString: "", defaultOption: { freePhase: { billingPeriod: { unit: "WEEK", value: 1 } } } })).toBe(7);
    expect(storeTrialDays({ identifier: "x", price: 1, priceString: "", introPrice: { price: 0, periodUnit: "DAY", periodNumberOfUnits: 1, cycles: 1 } })).toBe(1);
    expect(storeTrialDays({ identifier: "x", price: 1, priceString: "", introPrice: { price: 0.99, periodUnit: "MONTH", periodNumberOfUnits: 1, cycles: 1 } })).toBe(0);
    expect(storeTrialDays({ identifier: "x", price: 1, priceString: "", defaultOption: { freePhase: null } })).toBe(0);
  });
});
