import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  createCheckoutUrl: vi.fn(),
  createPortalUrl: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("@/shared/api/mobile-auth", () => ({
  getMobileCompatibleSession: async () => (mocks.user ? { user: mocks.user } : null),
}));
vi.mock("@/features/billing/server/stripe.server", () => ({ getStripe: () => ({}) }));
vi.mock("@/features/billing/server/billing.server", () => ({
  BillingError: class BillingError extends Error {},
  createCheckoutUrl: mocks.createCheckoutUrl,
  createPortalUrl: mocks.createPortalUrl,
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique } } }));

import { POST as portal } from "../portal/route";
import { POST as checkout } from "./route";

const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const request = (path: string, body: unknown, userAgent: string) =>
  new NextRequest(`http://localhost${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": userAgent },
    body: JSON.stringify(body),
  });
const order = { plan: "premium_monthly", locale: "fr", acceptTerms: true, waiveWithdrawal: true };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user = { id: "u1" };
  mocks.createCheckoutUrl.mockResolvedValue({ url: "https://checkout.stripe.test/s", kind: "checkout" });
  mocks.createPortalUrl.mockResolvedValue("https://billing.stripe.test/p");
  mocks.findUnique.mockResolvedValue({ stripeCustomerId: "cus_1" });
});

describe("Stripe from the store app", () => {
  it("refuses the checkout to the iOS and Android apps: they sell through their store only", async () => {
    for (const app of [`${SAFARI} SahaFitApp/ios`, "Mozilla/5.0 (Linux; Android 15) Chrome/141.0 Mobile SahaFitApp/android"]) {
      const response = await checkout(request("/api/billing/checkout", order, app));
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "STORE_APP" });
    }
    expect(mocks.createCheckoutUrl).not.toHaveBeenCalled();
  });

  it("refuses the customer portal to the store app (its plan changes are bought outside the store)", async () => {
    const response = await portal(request("/api/billing/portal", { locale: "fr" }, `${SAFARI} SahaFitApp/ios`));
    expect(response.status).toBe(403);
    expect(mocks.createPortalUrl).not.toHaveBeenCalled();
  });

  it("keeps both open to the website, Safari on iPhone included", async () => {
    const response = await checkout(request("/api/billing/checkout", order, SAFARI));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: "https://checkout.stripe.test/s", kind: "checkout" });
    const portalResponse = await portal(request("/api/billing/portal", { locale: "fr" }, SAFARI));
    expect(await portalResponse.json()).toEqual({ url: "https://billing.stripe.test/p" });
  });
});
