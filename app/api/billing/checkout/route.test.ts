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

const IPHONE_APP = `${SAFARI} SahaFitApp/ios`;
const ANDROID_APP = "Mozilla/5.0 (Linux; Android 15) Chrome/141.0 Mobile SahaFitApp/android SahaFitPush/fcm";
const GALAXY_APP = "Mozilla/5.0 (Linux; Android 15) Chrome/141.0 Mobile SahaFitApp/android SahaFitStore/galaxy SahaFitPush/fcm";

describe("Stripe from the iPhone app", () => {
  it("refuses the checkout: the iPhone app sells through the App Store only, whatever follows its name", async () => {
    for (const app of [IPHONE_APP, `${IPHONE_APP} SahaFitPush/fcm`]) {
      const response = await checkout(request("/api/billing/checkout", order, app));
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "STORE_APP" });
    }
    expect(mocks.createCheckoutUrl).not.toHaveBeenCalled();
  });

  it("refuses the customer portal (its plan changes are bought outside the App Store)", async () => {
    const response = await portal(request("/api/billing/portal", { locale: "fr" }, `${IPHONE_APP} SahaFitPush/fcm`));
    expect(response.status).toBe(403);
    expect(mocks.createPortalUrl).not.toHaveBeenCalled();
  });
});

describe("Stripe from the Android app", () => {
  it("opens the checkout, ending on the page that brings the member back into the app", async () => {
    const response = await checkout(request("/api/billing/checkout", order, ANDROID_APP));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: "https://checkout.stripe.test/s", kind: "checkout" });
    expect(mocks.createCheckoutUrl).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ userId: "u1", returnToApp: true }));
  });

  it("opens the customer portal with the same way back", async () => {
    const response = await portal(request("/api/billing/portal", { locale: "en" }, ANDROID_APP));
    expect(await response.json()).toEqual({ url: "https://billing.stripe.test/p" });
    expect(mocks.createPortalUrl).toHaveBeenCalledWith(expect.anything(), "u1", "en", { returnToApp: true });
  });

  it("takes no return address from the client", async () => {
    await checkout(request("/api/billing/checkout", { ...order, returnUrl: "https://evil.example", success_url: "https://evil.example" }, ANDROID_APP));
    const [, sent] = mocks.createCheckoutUrl.mock.calls[0] as [unknown, Record<string, unknown>];
    expect(Object.keys(sent).sort()).toEqual(["consentAt", "locale", "plan", "returnToApp", "userId"]);
  });
});

describe("Stripe from the Galaxy Store build of the Android app", () => {
  // The Galaxy Store allows another payment system: the build pays with Stripe like the site's APK
  it("opens the checkout with the way back into the app", async () => {
    const response = await checkout(request("/api/billing/checkout", order, GALAXY_APP));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: "https://checkout.stripe.test/s", kind: "checkout" });
    expect(mocks.createCheckoutUrl).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ userId: "u1", returnToApp: true }));
  });

  it("opens the customer portal with the same way back", async () => {
    const response = await portal(request("/api/billing/portal", { locale: "es" }, GALAXY_APP));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: "https://billing.stripe.test/p" });
    expect(mocks.createPortalUrl).toHaveBeenCalledWith(expect.anything(), "u1", "es", { returnToApp: true });
  });
});

describe("Stripe on the website", () => {
  it("keeps both open, Safari on iPhone included, with the website's own way back", async () => {
    const response = await checkout(request("/api/billing/checkout", order, SAFARI));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: "https://checkout.stripe.test/s", kind: "checkout" });
    expect(mocks.createCheckoutUrl).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ returnToApp: false }));
    const portalResponse = await portal(request("/api/billing/portal", { locale: "fr" }, SAFARI));
    expect(await portalResponse.json()).toEqual({ url: "https://billing.stripe.test/p" });
    expect(mocks.createPortalUrl).toHaveBeenCalledWith(expect.anything(), "u1", "fr", { returnToApp: false });
  });
});
