import { describe, expect, it } from "vitest";

import { DEFAULT_OFFERS, offersFrom, parseEuros, trialDaysFrom, trialDaysLabel } from "./offers";

describe("offersFrom", () => {
  it("takes the Stripe price of each lookup key and the trial written on the products", () => {
    const offers = offersFrom(
      [
        { lookup_key: "sahafit_premium_monthly", unit_amount: 1499 },
        { lookup_key: "someone_else_premium_monthly", unit_amount: 1 },
      ],
      [
        { id: "sahafit_premium", metadata: { sahafit_trial_days: "1" } },
        { id: "sahafit_coach_pro", metadata: { sahafit_trial_days: "30" } },
      ],
    );
    expect(offers.premium_monthly).toEqual({ amountCents: 1499, trialDays: 1 });
    // Same product: the yearly Premium has the same trial, and its default price
    expect(offers.premium_yearly).toEqual({ amountCents: 8999, trialDays: 1 });
    // 30 days is out of range: the default stays
    expect(offers.coach_pro).toEqual(DEFAULT_OFFERS.coach_pro);
  });

  it("keeps the defaults when Stripe has nothing", () => {
    expect(offersFrom([], [])).toEqual(DEFAULT_OFFERS);
  });
});

describe("trial and price input", () => {
  it("reads a trial of 0 to 7 whole days", () => {
    expect(trialDaysFrom("0")).toBe(0);
    expect(trialDaysFrom("7")).toBe(7);
    expect(trialDaysFrom("8")).toBeNull();
    expect(trialDaysFrom("2.5")).toBeNull();
    expect(trialDaysFrom("")).toBeNull();
    expect(trialDaysFrom(undefined)).toBeNull();
    expect([0, 1, 3].map(trialDaysLabel)).toEqual(["Pas d'essai", "24 heures", "3 jours"]);
  });

  it("reads the prices typed by the admin, with a comma or a dot", () => {
    expect(parseEuros("14,99")).toBe(1499);
    expect(parseEuros("14.9")).toBe(1490);
    expect(parseEuros(" 89 € ")).toBe(8900);
    expect(parseEuros("0,49")).toBeNull();
    expect(parseEuros("1000")).toBeNull();
    expect(parseEuros("12,999")).toBeNull();
    expect(parseEuros("-5")).toBeNull();
    expect(parseEuros("abc")).toBeNull();
  });
});
