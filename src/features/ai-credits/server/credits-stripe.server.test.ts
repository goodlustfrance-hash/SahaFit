import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  grantCredits: vi.fn(),
  ensureCustomer: vi.fn(),
  getStripe: vi.fn(),
}));
vi.mock("./credits.server", () => ({ grantCredits: mocks.grantCredits }));
vi.mock("@/features/billing/server/billing.server", () => ({ ensureCustomer: mocks.ensureCustomer, stripeLocale: (locale: string) => locale }));
vi.mock("@/features/billing/server/stripe.server", () => ({ getStripe: mocks.getStripe }));
vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "https://saha-fit.com/", STRIPE_AUTOMATIC_TAX: false } }));

import { confirmCreditsCheckout, createCreditsCheckoutUrl, grantStripeCreditsCheckout } from "./credits-stripe.server";

import type Stripe from "stripe";

const session = (fields: Partial<Stripe.Checkout.Session>) =>
  ({
    id: "cs_1",
    mode: "payment",
    payment_status: "paid",
    client_reference_id: "u1",
    metadata: { kind: "ai_credits", userId: "u1", pack: "credits_300" },
    amount_total: 699,
    currency: "eur",
    ...fields,
  }) as Stripe.Checkout.Session;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.grantCredits.mockResolvedValue("granted");
  mocks.ensureCustomer.mockResolvedValue("cus_1");
});

describe("credits checkout", () => {
  it("opens a one-time payment for the pack, taxes included, back to the profile", async () => {
    const create = vi.fn(async () => ({ url: "https://checkout.stripe.com/c/pay/cs_1" }));
    const stripe = { checkout: { sessions: { create } } } as unknown as Stripe;
    const url = await createCreditsCheckoutUrl(stripe, { userId: "u1", pack: "credits_100", locale: "fr", consentAt: new Date("2026-10-05T10:00:00Z") });
    expect(url).toBe("https://checkout.stripe.com/c/pay/cs_1");
    const [params] = create.mock.calls[0] as unknown as [Stripe.Checkout.SessionCreateParams];
    expect(params.mode).toBe("payment");
    expect(params.customer).toBe("cus_1");
    expect(params.line_items?.[0]?.price_data).toMatchObject({ currency: "eur", unit_amount: 299, tax_behavior: "inclusive" });
    expect(params.metadata).toEqual({ kind: "ai_credits", userId: "u1", pack: "credits_100", consent_at: "2026-10-05T10:00:00.000Z" });
    expect(params.success_url).toBe("https://saha-fit.com/fr/profile?credits=success&session_id={CHECKOUT_SESSION_ID}#credits");
    expect(params.cancel_url).toBe("https://saha-fit.com/fr/profile#credits");
  });

  it("ends on the page that opens the Android app again, which needs no session", async () => {
    const create = vi.fn(async () => ({ url: "https://checkout.stripe.com/c/pay/cs_1" }));
    const stripe = { checkout: { sessions: { create } } } as unknown as Stripe;
    await createCreditsCheckoutUrl(stripe, { userId: "u1", pack: "credits_300", locale: "es", consentAt: new Date(), returnToApp: true });
    const [params] = create.mock.calls[0] as unknown as [Stripe.Checkout.SessionCreateParams];
    expect(params.success_url).toBe(
      "https://saha-fit.com/api/billing/app-return?kind=credits&locale=es&status=success&session_id={CHECKOUT_SESSION_ID}",
    );
    expect(params.cancel_url).toBe("https://saha-fit.com/api/billing/app-return?kind=credits&locale=es&status=cancel");
  });
});

describe("grantStripeCreditsCheckout", () => {
  it("credits a paid credits checkout once, keyed by its session", async () => {
    expect(await grantStripeCreditsCheckout(session({}))).toBe("granted");
    expect(mocks.grantCredits).toHaveBeenCalledWith({
      userId: "u1",
      source: "stripe",
      externalId: "cs_1",
      pack: "credits_300",
      credits: 300,
      amountCents: 699,
      currency: "eur",
    });
  });

  it("ignores subscriptions, unpaid sessions and unknown packs", async () => {
    expect(await grantStripeCreditsCheckout(session({ mode: "subscription" }))).toBe("ignored");
    expect(await grantStripeCreditsCheckout(session({ payment_status: "unpaid" }))).toBe("ignored");
    expect(await grantStripeCreditsCheckout(session({ metadata: { kind: "ai_credits", userId: "u1", pack: "credits_9999" } }))).toBe("ignored");
    expect(await grantStripeCreditsCheckout(session({ metadata: { userId: "u1", pack: "credits_300" } }))).toBe("ignored");
    expect(mocks.grantCredits).not.toHaveBeenCalled();
  });
});

describe("confirmCreditsCheckout", () => {
  it("credits the member's own paid session on the way back", async () => {
    const retrieve = vi.fn(async () => session({}));
    mocks.getStripe.mockReturnValue({ checkout: { sessions: { retrieve } } });
    expect(await confirmCreditsCheckout("u1", "cs_1")).toBe("success");
    expect(mocks.grantCredits).toHaveBeenCalledTimes(1);
  });

  it("never credits another member's session", async () => {
    mocks.getStripe.mockReturnValue({ checkout: { sessions: { retrieve: async () => session({ client_reference_id: "u2" }) } } });
    expect(await confirmCreditsCheckout("u1", "cs_1")).toBe("pending");
    expect(mocks.grantCredits).not.toHaveBeenCalled();
  });

  it("waits for the webhook when the payment is not confirmed yet or Stripe is off", async () => {
    mocks.getStripe.mockReturnValue({ checkout: { sessions: { retrieve: async () => session({ payment_status: "unpaid" }) } } });
    expect(await confirmCreditsCheckout("u1", "cs_1")).toBe("pending");
    mocks.getStripe.mockReturnValue(null);
    expect(await confirmCreditsCheckout("u1", "cs_1")).toBe("pending");
  });
});
