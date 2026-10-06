import { describe, expect, it, vi } from "vitest";

vi.mock("@/shared/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/shared/lib/mail/sendEmail", () => ({ sendEmail: vi.fn() }));
vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "https://saha-fit.com" } }));

import { confirmationDetails } from "./confirmation.server";

import type Stripe from "stripe";

// 5 October 2026, 12:00 UTC (14:00 in Paris), and 5 November 2026
const OCT_5 = Date.UTC(2026, 9, 5, 12) / 1000;
const NOV_5 = Date.UTC(2026, 10, 5, 12) / 1000;

const subscription = (status: string, amount: number, interval: "month" | "year", metadata: Record<string, string> = {}) =>
  ({
    status,
    trial_end: status === "trialing" ? OCT_5 : null,
    metadata,
    items: { data: [{ current_period_end: NOV_5, price: { unit_amount: amount, recurring: { interval } } }] },
  }) as unknown as Stripe.Subscription;

describe("confirmationDetails", () => {
  it("gives the end of the free trial instead of a payment date", () => {
    const details = confirmationDetails("premium_yearly", subscription("trialing", 8999, "year"));
    expect(details.planName).toBe("SahaFit Premium annuel");
    expect(details.price.replace(/\s/g, " ")).toBe("89,99 € / an");
    expect(details.trialEnd).toBe("5 octobre 2026 à 14:00");
    expect(details.nextPayment).toBeNull();
  });

  it("gives the next payment and the price after the student discount", () => {
    const details = confirmationDetails("premium_monthly", subscription("active", 1299, "month", { discount: "20" }));
    expect(details.price.replace(/\s/g, " ")).toBe("10,39 € / mois");
    expect(details.discountPercent).toBe(20);
    expect(details.trialEnd).toBeNull();
    expect(details.nextPayment).toBe("5 novembre 2026");
  });
});

describe("confirmationDetails with a promotion code", () => {
  const withCoupon = (coupon: Partial<Stripe.Coupon>) =>
    ({ ...subscription("active", 1299, "month"), discounts: [{ source: { type: "coupon", coupon: { currency: null, ...coupon } } }] }) as Stripe.Subscription;
  const price = (coupon: Partial<Stripe.Coupon>) => confirmationDetails("premium_monthly", withCoupon(coupon)).price.replace(/\s/g, " ");

  it("gives the price the member pays, for as long as the code lasts", () => {
    expect(price({ percent_off: 50, duration: "repeating", duration_in_months: 3 })).toBe("6,50 € / mois pendant 3 mois, puis 12,99 € / mois");
    expect(price({ amount_off: 500, currency: "eur", duration: "once" })).toBe("7,99 € la première échéance, puis 12,99 € / mois");
    expect(price({ percent_off: 10, duration: "forever" })).toBe("11,69 € / mois");
    // A coupon id only (not expanded), or in another currency: the usual price
    expect(price({ amount_off: 500, currency: "usd", duration: "forever" })).toBe("12,99 € / mois");
  });
});

describe("SubscriptionConfirmedEmail", () => {
  it("renders the trial, the price and the withdrawal waiver", async () => {
    const { render } = await import("@react-email/components");
    const { SubscriptionConfirmedEmail } = await import("@emails/SubscriptionConfirmedEmail");
    const html = await render(
      SubscriptionConfirmedEmail({
        ...confirmationDetails("premium_monthly", subscription("trialing", 1299, "month")),
        firstName: "Abdel",
        subscriptionUrl: "https://saha-fit.com/fr/abonnement",
        termsUrl: "https://saha-fit.com/fr/legal/sales",
      }),
    );
    expect(html).toContain("Merci Abdel");
    expect(html).toContain("SahaFit Premium mensuel");
    expect(html).toContain("5 octobre 2026");
    expect(html).toContain("L221-28");
    expect(html).toContain("https://saha-fit.com/fr/legal/sales");
  });
});
