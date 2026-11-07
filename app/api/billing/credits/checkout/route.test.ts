import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  createCreditsCheckoutUrl: vi.fn(),
}));

vi.mock("@/shared/api/mobile-auth", () => ({
  getMobileCompatibleSession: async () => (mocks.user ? { user: mocks.user } : null),
}));
vi.mock("@/features/billing/server/stripe.server", () => ({ getStripe: () => ({}) }));
vi.mock("@/features/billing/server/billing.server", () => ({ BillingError: class BillingError extends Error {} }));
vi.mock("@/features/ai-credits/server/credits-stripe.server", () => ({ createCreditsCheckoutUrl: mocks.createCreditsCheckoutUrl }));

import { POST } from "./route";

const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const ANDROID_APP = "Mozilla/5.0 (Linux; Android 15) Chrome/141.0 Mobile SahaFitApp/android";
const GALAXY_APP = `${ANDROID_APP} SahaFitStore/galaxy SahaFitPush/fcm`;
const order = { pack: "credits_300", locale: "fr", acceptTerms: true, waiveWithdrawal: true };
const request = (userAgent: string) =>
  new NextRequest("http://localhost/api/billing/credits/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": userAgent },
    body: JSON.stringify(order),
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user = { id: "u1" };
  mocks.createCreditsCheckoutUrl.mockResolvedValue("https://checkout.stripe.test/c");
});

describe("AI credits checkout", () => {
  it("is refused to the iPhone app, extra tokens after its name included", async () => {
    for (const app of [`${SAFARI} SahaFitApp/ios`, `${SAFARI} SahaFitApp/ios SahaFitPush/fcm`]) {
      const response = await POST(request(app));
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "STORE_APP" });
    }
    expect(mocks.createCreditsCheckoutUrl).not.toHaveBeenCalled();
  });

  it("opens Stripe to the Android app, ending on the page that opens the app again", async () => {
    const response = await POST(request(ANDROID_APP));
    expect(await response.json()).toEqual({ url: "https://checkout.stripe.test/c" });
    expect(mocks.createCreditsCheckoutUrl).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ pack: "credits_300", returnToApp: true }));
  });

  it("opens Stripe to the Galaxy Store build too, with the same way back (that store allows another payment system)", async () => {
    const response = await POST(request(GALAXY_APP));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: "https://checkout.stripe.test/c" });
    expect(mocks.createCreditsCheckoutUrl).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ pack: "credits_300", returnToApp: true }),
    );
  });

  it("keeps the website's way back for a browser", async () => {
    const response = await POST(request(SAFARI));
    expect(response.status).toBe(200);
    expect(mocks.createCreditsCheckoutUrl).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ returnToApp: false }));
  });

  it("still needs a signed-in member", async () => {
    mocks.user = null;
    expect((await POST(request(ANDROID_APP))).status).toBe(401);
  });
});
