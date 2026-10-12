import { describe, expect, it } from "vitest";

import {
  appLaunchReturnPath,
  appReturnDeepLink,
  appReturnLocale,
  appReturnPageUrl,
  appReturnPath,
  isAppPaymentReturn,
  parseAppPaymentReturn,
  readAppReturn,
} from "./app-return";

const SITE = "https://saha-fit.com/";
const query = (url: string) => new URL(url).searchParams;

describe("return addresses given to Stripe for the Android app", () => {
  it("ends a paid checkout on the return page with Stripe's session template left as is", () => {
    const url = appReturnPageUrl(SITE, "en", "checkout", "success");
    expect(url).toBe("https://saha-fit.com/api/billing/app-return?kind=checkout&locale=en&status=success&session_id={CHECKOUT_SESSION_ID}");
  });

  it("builds the cancel, credits and portal returns, never with a session template", () => {
    expect(appReturnPageUrl(SITE, "fr", "checkout", "cancel")).toBe("https://saha-fit.com/api/billing/app-return?kind=checkout&locale=fr&status=cancel");
    expect(appReturnPageUrl(SITE, "ar", "credits", "success")).toContain("kind=credits&locale=ar&status=success&session_id={CHECKOUT_SESSION_ID}");
    expect(appReturnPageUrl(SITE, "zh-CN", "portal")).toBe("https://saha-fit.com/api/billing/app-return?kind=portal&locale=zh-CN");
    // The portal has no status, and a checkout without one is a cancel (nothing promised)
    expect(appReturnPageUrl(SITE, "fr", "portal", "success")).not.toContain("status");
    expect(appReturnPageUrl(SITE, "fr", "checkout")).toContain("status=cancel");
  });

  it("keeps an unknown language out of the address", () => {
    expect(query(appReturnPageUrl(SITE, "de", "portal")).get("locale")).toBe("fr");
  });
});

describe("the return page's address", () => {
  it("reads the returns SahaFit built", () => {
    expect(readAppReturn(new URLSearchParams("kind=checkout&status=success&session_id=cs_test_a1B2c3"))).toEqual({
      kind: "checkout",
      status: "success",
      sessionId: "cs_test_a1B2c3",
    });
    expect(readAppReturn(new URLSearchParams("kind=credits&status=cancel&session_id=cs_live_x"))).toEqual({
      kind: "credits",
      status: "cancel",
      sessionId: null,
    });
    expect(readAppReturn(new URLSearchParams("kind=portal&status=success"))).toEqual({ kind: "portal", status: null, sessionId: null });
  });

  it("drops anything else: unknown kinds or statuses, session ids that are not Stripe's", () => {
    expect(readAppReturn(new URLSearchParams("kind=https://evil.example"))).toBeNull();
    expect(readAppReturn(new URLSearchParams("kind=checkout"))).toBeNull();
    expect(readAppReturn(new URLSearchParams("kind=checkout&status=paid"))).toBeNull();
    for (const sessionId of ["{CHECKOUT_SESSION_ID}", "cs_1&next=//evil", "pi_123", "cs_<script>", ""]) {
      const params = new URLSearchParams({ kind: "checkout", status: "success", session_id: sessionId });
      expect(readAppReturn(params)?.sessionId).toBeNull();
    }
  });

  it("speaks the language it was given, French otherwise", () => {
    expect(appReturnLocale(new URLSearchParams("locale=ar"))).toBe("ar");
    expect(appReturnLocale(new URLSearchParams("locale=xx"))).toBe("fr");
    expect(appReturnLocale(new URLSearchParams(""))).toBe("fr");
  });
});

describe("the deep link back into the app", () => {
  it("opens the app's existing scheme on its own path, with the checked values only", () => {
    expect(appReturnDeepLink({ kind: "checkout", status: "success", sessionId: "cs_test_1" })).toBe(
      "com.software4u.sahafit://auth/billing?kind=checkout&status=success&session_id=cs_test_1",
    );
    expect(appReturnDeepLink({ kind: "portal", status: null, sessionId: null })).toBe("com.software4u.sahafit://auth/billing?kind=portal");
    expect(appReturnDeepLink(null)).toBe("com.software4u.sahafit://auth/billing");
  });

  it("is told apart from the end of a Google sign-in and from other addresses", () => {
    expect(isAppPaymentReturn("com.software4u.sahafit://auth/billing?kind=portal")).toBe(true);
    expect(isAppPaymentReturn("com.software4u.sahafit://auth/billing")).toBe(true);
    expect(isAppPaymentReturn("com.software4u.sahafit://auth?token=abc")).toBe(false);
    expect(isAppPaymentReturn("com.software4u.sahafit://auth/billingX")).toBe(false);
    expect(isAppPaymentReturn("https://saha-fit.com/api/billing/app-return?kind=portal")).toBe(false);
  });

  it("is read back in the app with the same checks", () => {
    const link = appReturnDeepLink({ kind: "credits", status: "success", sessionId: "cs_live_9" });
    expect(parseAppPaymentReturn(link)).toEqual({ kind: "credits", status: "success", sessionId: "cs_live_9" });
    expect(parseAppPaymentReturn("com.software4u.sahafit://auth/billing?kind=checkout&status=success&session_id=../x")).toEqual({
      kind: "checkout",
      status: "success",
      sessionId: null,
    });
    expect(parseAppPaymentReturn("com.software4u.sahafit://auth/billing")).toBeNull();
    expect(parseAppPaymentReturn("com.software4u.sahafit://auth?token=abc")).toBeNull();
  });
});

describe("the page the app shows after the return", () => {
  it("uses the website's return addresses, which confirm a paid checkout at once", () => {
    expect(appReturnPath({ kind: "checkout", status: "success", sessionId: "cs_test_1" }, "en")).toBe(
      "/en/abonnement?checkout=success&session_id=cs_test_1",
    );
    expect(appReturnPath({ kind: "checkout", status: "cancel", sessionId: null }, "fr")).toBe("/fr/abonnement?checkout=cancel");
    expect(appReturnPath({ kind: "credits", status: "success", sessionId: "cs_test_2" }, "ar")).toBe(
      "/ar/profile?credits=success&session_id=cs_test_2#credits",
    );
  });

  it("stays on the current page (its data read again) when there is nothing to confirm", () => {
    expect(appReturnPath({ kind: "portal", status: null, sessionId: null }, "fr")).toBeNull();
    expect(appReturnPath({ kind: "credits", status: "cancel", sessionId: null }, "fr")).toBeNull();
    expect(appReturnPath({ kind: "checkout", status: "success", sessionId: null }, "fr")).toBeNull();
    expect(appReturnPath(null, "fr")).toBeNull();
  });
});

describe("the page the app opens when the deep link launched it (Android had closed it during the payment)", () => {
  it("confirms a paid checkout at once, as when the app was running", () => {
    expect(appLaunchReturnPath("com.software4u.sahafit://auth/billing?kind=checkout&status=success&session_id=cs_test_1", "en")).toBe(
      "/en/abonnement?checkout=success&session_id=cs_test_1",
    );
    expect(appLaunchReturnPath("com.software4u.sahafit://auth/billing?kind=credits&status=success&session_id=cs_live_2", "pt")).toBe(
      "/pt/profile?credits=success&session_id=cs_live_2#credits",
    );
    expect(appLaunchReturnPath("com.software4u.sahafit://auth/billing?kind=checkout&status=cancel", "ru")).toBe("/ru/abonnement?checkout=cancel");
  });

  it("otherwise opens the page the member paid from", () => {
    expect(appLaunchReturnPath("com.software4u.sahafit://auth/billing?kind=credits&status=cancel", "ar")).toBe("/ar/profile#credits");
    expect(appLaunchReturnPath("com.software4u.sahafit://auth/billing?kind=portal", "zh-CN")).toBe("/zh-CN/abonnement");
    expect(appLaunchReturnPath("com.software4u.sahafit://auth/billing?kind=checkout&status=success", "fr")).toBe("/fr/abonnement");
    expect(appLaunchReturnPath("com.software4u.sahafit://auth/billing", "de")).toBe("/fr/abonnement");
  });

  it("leaves every other launch address alone (the end of a Google sign-in, a plain start)", () => {
    expect(appLaunchReturnPath("com.software4u.sahafit://auth?token=abc", "fr")).toBeNull();
    expect(appLaunchReturnPath("com.software4u.sahafit://auth/billingX?kind=portal", "fr")).toBeNull();
    expect(appLaunchReturnPath("https://saha-fit.com/fr", "fr")).toBeNull();
  });
});
