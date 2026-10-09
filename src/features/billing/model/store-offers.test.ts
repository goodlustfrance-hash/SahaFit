import { describe, expect, it } from "vitest";

import { productsWithTrial, storeOffersFrom, storeTrialDays, storeYearlySavingPercent, withTrialEligibility } from "./store-offers";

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

  it("keeps an App Store trial only when Apple says the Apple Account is eligible", () => {
    const freeIntro = { introPrice: { price: 0, periodUnit: "DAY", periodNumberOfUnits: 3, cycles: 1 } };
    const offers = storeOffersFrom([
      pkg("sahafit_premium_monthly", 9.99, freeIntro),
      pkg("sahafit_premium_yearly", 79.99, freeIntro),
      pkg("sahafit_coach_pro", 29.99, freeIntro),
      pkg("sahafit_coach_elite", 59.99, freeIntro),
      pkg("sahafit_coach_starter", 14.99),
    ]);
    expect(productsWithTrial(offers)).toEqual(["sahafit_premium_monthly", "sahafit_premium_yearly", "sahafit_coach_pro", "sahafit_coach_elite"]);

    // 2 eligible, 1 ineligible (trial already used), 0 unknown; the elite product is missing from the answer
    const checked = withTrialEligibility(offers, {
      sahafit_premium_monthly: { status: 2 },
      sahafit_premium_yearly: { status: 1 },
      sahafit_coach_pro: { status: 0 },
    });
    expect(Object.fromEntries(Object.values(checked).map((offer) => [offer?.plan, offer?.trialDays]))).toEqual({
      premium_monthly: 3,
      premium_yearly: 0,
      coach_pro: 0,
      coach_elite: 0,
      coach_starter: 0,
    });
    // The price and the package to buy are untouched
    expect(checked.premium_yearly).toMatchObject({ price: 79.99, priceString: "79,99 €", pkg: offers.premium_yearly?.pkg });
    // No answer at all (the call failed): no trial is promised
    expect(Object.values(withTrialEligibility(offers, {})).every((offer) => offer?.trialDays === 0)).toBe(true);
  });
});
