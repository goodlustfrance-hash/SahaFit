import { describe, expect, it } from "vitest";

import { couponParams, describeCoupon, endOfDayInParis, promoInputSchema } from "./promo";

const input = {
  code: " rentree-20 ",
  kind: "percent" as const,
  value: 20,
  duration: "repeating" as const,
  months: 3,
  target: "premium" as const,
  maxRedemptions: 100,
  lastDay: "2026-12-31",
  firstTimeOnly: true,
};

describe("promo codes", () => {
  it("checks the input and writes the code in capitals", () => {
    const parsed = promoInputSchema.parse(input);
    expect(parsed.code).toBe("RENTREE-20");
    expect(promoInputSchema.safeParse({ ...input, code: "a b" }).success).toBe(false);
    expect(promoInputSchema.safeParse({ ...input, value: 120 }).success).toBe(false);
    expect(promoInputSchema.safeParse({ ...input, kind: "amount", value: 4.5 }).success).toBe(false);
    expect(promoInputSchema.safeParse({ ...input, months: null }).success).toBe(false);
  });

  it("makes the Stripe coupon: percent or euros, duration, offers", () => {
    const parsed = promoInputSchema.parse(input);
    expect(couponParams(parsed)).toMatchObject({
      percent_off: 20,
      duration: "repeating",
      duration_in_months: 3,
      applies_to: { products: ["sahafit_premium"] },
    });
    const euros = couponParams(promoInputSchema.parse({ ...input, kind: "amount", value: 500, duration: "once", months: null, target: "all" }));
    expect(euros).toMatchObject({ amount_off: 500, currency: "eur", duration: "once" });
    expect(euros).not.toHaveProperty("applies_to");
    expect(euros).not.toHaveProperty("duration_in_months");
  });

  it("ends a code at midnight in Paris, winter or summer", () => {
    // 31 December: UTC+1, the last second is 22:59:59 UTC
    expect(new Date(endOfDayInParis("2026-12-31") * 1000).toISOString()).toBe("2026-12-31T22:59:59.000Z");
    // 15 July: UTC+2
    expect(new Date(endOfDayInParis("2026-07-15") * 1000).toISOString()).toBe("2026-07-15T21:59:59.000Z");
  });

  it("says the discount and its duration in words", () => {
    expect(describeCoupon({ percent_off: 20, amount_off: null, duration: "once", duration_in_months: null })).toEqual({
      discount: "-20 %",
      duration: "sur le premier paiement",
    });
    const euros = describeCoupon({ percent_off: null, amount_off: 500, duration: "repeating", duration_in_months: 3 });
    expect(euros.discount.replace(/\s/g, " ")).toBe("-5,00 €");
    expect(euros.duration).toBe("pendant 3 mois");
  });
});
