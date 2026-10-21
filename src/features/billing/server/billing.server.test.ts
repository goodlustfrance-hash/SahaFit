import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  storeCount: vi.fn(),
  stripeSubscriptions: vi.fn(),
}));

vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    user: { findUnique: mocks.findUnique, updateMany: vi.fn() },
    storeSubscription: { count: mocks.storeCount },
    stripeSubscription: { findMany: mocks.stripeSubscriptions },
    userProgramEnrollment: { findMany: async () => [] },
  },
}));
vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "https://saha-fit.com/", STRIPE_AUTOMATIC_TAX: false } }));
vi.mock("./sync.server", () => ({ forgetCustomer: vi.fn() }));
vi.mock("./stripe.server", () => ({ getStripe: () => null }));
vi.mock("./offer.server", () => ({ getOffers: async () => ({ premium_monthly: { trialDays: 0 } }) }));
vi.mock("./catalog.server", () => ({ findPortalConfiguration: async () => null, findPrice: async () => ({ id: "price_1" }) }));
vi.mock("./access.server", () => ({ getAccess: vi.fn() }));

import { createCheckoutUrl, createPortalUrl } from "./billing.server";

import type Stripe from "stripe";

const checkoutCreate = vi.fn(async () => ({ url: "https://checkout.stripe.com/c/pay/cs_1" }));
const portalCreate = vi.fn(async () => ({ url: "https://billing.stripe.com/p/session/1" }));
const stripe = {
  customers: { retrieve: async () => ({ id: "cus_1", deleted: false }) },
  checkout: { sessions: { create: checkoutCreate, list: async () => ({ data: [] }), expire: vi.fn() } },
  billingPortal: { sessions: { create: portalCreate } },
} as unknown as Stripe;

const order = { userId: "u1", plan: "premium_monthly" as const, locale: "pt", consentAt: new Date("2026-10-12T08:00:00Z") };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findUnique.mockResolvedValue({ id: "u1", email: "u1@example.com", name: "U", stripeCustomerId: "cus_1" });
  mocks.storeCount.mockResolvedValue(0);
  mocks.stripeSubscriptions.mockResolvedValue([]);
});

describe("Stripe's way back", () => {
  it("returns a website checkout to the subscriptions page, as before", async () => {
    await createCheckoutUrl(stripe, order);
    const [params] = checkoutCreate.mock.calls[0] as unknown as [Stripe.Checkout.SessionCreateParams];
    expect(params.success_url).toBe("https://saha-fit.com/pt/abonnement?checkout=success&session_id={CHECKOUT_SESSION_ID}");
    expect(params.cancel_url).toBe("https://saha-fit.com/pt/abonnement?checkout=cancel");
  });

  it("returns an Android app checkout to the page that opens the app again", async () => {
    await createCheckoutUrl(stripe, { ...order, returnToApp: true });
    const [params] = checkoutCreate.mock.calls[0] as unknown as [Stripe.Checkout.SessionCreateParams];
    expect(params.success_url).toBe("https://saha-fit.com/api/billing/app-return?kind=checkout&locale=pt&status=success&session_id={CHECKOUT_SESSION_ID}");
    expect(params.cancel_url).toBe("https://saha-fit.com/api/billing/app-return?kind=checkout&locale=pt&status=cancel");
  });

  it("sends the portal back to the subscriptions page on the website, to the app's return page from the app", async () => {
    await createPortalUrl(stripe, "u1", "fr");
    expect(portalCreate).toHaveBeenLastCalledWith(expect.objectContaining({ return_url: "https://saha-fit.com/fr/abonnement?from=portal" }));
    await createPortalUrl(stripe, "u1", "ru", { returnToApp: true });
    expect(portalCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({ return_url: "https://saha-fit.com/api/billing/app-return?kind=portal&locale=ru" }),
    );
  });

  it("keeps the app's way back when a member with a subscription is sent to the portal instead", async () => {
    mocks.stripeSubscriptions.mockResolvedValue([{ status: "active" }]);
    const result = await createCheckoutUrl(stripe, { ...order, returnToApp: true });
    expect(result.kind).toBe("portal");
    expect(portalCreate).toHaveBeenCalledWith(expect.objectContaining({ return_url: "https://saha-fit.com/api/billing/app-return?kind=portal&locale=pt" }));
    expect(checkoutCreate).not.toHaveBeenCalled();
  });
});
