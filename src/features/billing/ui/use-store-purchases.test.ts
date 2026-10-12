import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The real Capacitor core and RevenueCat plugin, over a fake native bridge: what the iPhone app's page runs. The plugin
 * proxy answers every property ("then" included), so the helper must never resolve a promise with it.
 */

interface NativeCall {
  method: string;
  options: Record<string, unknown>;
}

let calls: NativeCall[] = [];
let configured = false;

const answers: Record<string, () => unknown> = {
  isConfigured: () => ({ isConfigured: configured }),
  logIn: () => ({ customerInfo: {}, created: false }),
  getOfferings: () => ({ current: { availablePackages: [] } }),
};

function installBridge(platform: "ios" | "android") {
  const win = globalThis as Record<string, unknown>;
  delete win.androidBridge;
  delete win.webkit;
  if (platform === "android") win.androidBridge = {};
  else win.webkit = { messageHandlers: { bridge: { postMessage: () => undefined } } };
  win.Capacitor = {
    PluginHeaders: [
      {
        name: "Purchases",
        methods: [
          { name: "configure", rtype: "none" },
          { name: "isConfigured", rtype: "promise" },
          { name: "logIn", rtype: "promise" },
          { name: "getOfferings", rtype: "promise" },
        ],
      },
    ],
    nativePromise: async (_plugin: string, method: string, options: Record<string, unknown>) => {
      calls.push({ method, options });
      return answers[method]();
    },
    nativeCallback: (_plugin: string, method: string, options: Record<string, unknown>) => {
      calls.push({ method, options });
      if (method === "configure") configured = true;
      return "callback-1";
    },
  };
}

/** Settles within 1 s, or says it never does (the bug: an endless "loading offers"). */
const settled = <T>(promise: Promise<T>) =>
  Promise.race([promise, new Promise<"never settles">((resolve) => setTimeout(() => resolve("never settles"), 1000))]);

describe("purchasesFor", () => {
  beforeEach(() => {
    vi.resetModules();
    calls = [];
    configured = false;
    installBridge("ios");
  });

  it("hands the configured plugin back without waiting forever", async () => {
    const { purchasesFor } = await import("./use-store-purchases");
    const result = await settled(purchasesFor("appl_key", "member-1"));
    expect(result).not.toBe("never settles");
    const { Purchases } = result as Awaited<ReturnType<typeof purchasesFor>>;
    await expect(settled(Purchases.getOfferings())).resolves.toEqual({ current: { availablePackages: [] } });
    expect(calls.find((call) => call.method === "configure")?.options).toEqual({ apiKey: "appl_key", appUserID: "member-1" });
  });

  it("never configures RevenueCat in the Android app: it pays with Stripe like the website", async () => {
    installBridge("android");
    // The page runs in the app's WebView (nativePlatform() answers only in a window)
    vi.stubGlobal("window", globalThis);
    try {
      const { purchasesFor } = await import("./use-store-purchases");
      await expect(purchasesFor("goog_key", "member-1")).rejects.toThrow("NO_STORE_BILLING_ON_ANDROID");
      expect(calls).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reads the prices for a visitor anonymously, then moves the SDK to the member who signs in", async () => {
    const { purchasesFor } = await import("./use-store-purchases");
    await settled(purchasesFor("appl_key", null));
    expect(calls.find((call) => call.method === "configure")?.options).toEqual({ apiKey: "appl_key" });

    await settled(purchasesFor("appl_key", "member-1"));
    expect(calls.filter((call) => call.method === "configure")).toHaveLength(1);
    expect(calls.find((call) => call.method === "logIn")?.options).toEqual({ appUserID: "member-1" });
  });
});

describe("purchaseErrorDetail", () => {
  it("shows RevenueCat's readable code, its number and the store's reason", async () => {
    const { purchaseErrorDetail } = await import("./use-store-purchases");
    const rejected = {
      code: "11",
      message: "There was a credentials issue.",
      data: { readableErrorCode: "INVALID_CREDENTIALS_ERROR", underlyingErrorMessage: "Invalid Play Store credentials." },
    };
    expect(purchaseErrorDetail(rejected)).toBe("INVALID_CREDENTIALS_ERROR · #11 · Invalid Play Store credentials.");
    expect(purchaseErrorDetail({ code: "5", message: "The product is not available for purchase." })).toBe(
      "#5 · The product is not available for purchase.",
    );
    expect(purchaseErrorDetail(new Error("productCategory is missing"))).toBe("productCategory is missing");
    expect(purchaseErrorDetail(null)).toBe("UNKNOWN");
  });
});

describe("introEligibility", () => {
  it("asks Apple only for the products with a trial, and passes its answer on", async () => {
    const { introEligibility } = await import("./use-store-purchases");
    const check = vi.fn().mockResolvedValue({ sahafit_premium_monthly: { status: 2, description: "eligible" } });
    await expect(introEligibility({ checkTrialOrIntroductoryPriceEligibility: check }, [])).resolves.toEqual({});
    expect(check).not.toHaveBeenCalled();

    await expect(introEligibility({ checkTrialOrIntroductoryPriceEligibility: check }, ["sahafit_premium_monthly"])).resolves.toEqual({
      sahafit_premium_monthly: { status: 2, description: "eligible" },
    });
    expect(check).toHaveBeenCalledWith({ productIdentifiers: ["sahafit_premium_monthly"] });
  });

  it("says nothing (no trial promised) when Apple fails or does not answer in time", async () => {
    const { introEligibility } = await import("./use-store-purchases");
    const failing = vi.fn().mockRejectedValue(new Error("Unable to check eligibility"));
    await expect(introEligibility({ checkTrialOrIntroductoryPriceEligibility: failing }, ["sahafit_premium_monthly"])).resolves.toEqual({});

    vi.useFakeTimers();
    try {
      const silent = vi.fn().mockReturnValue(new Promise(() => undefined));
      const answer = introEligibility({ checkTrialOrIntroductoryPriceEligibility: silent }, ["sahafit_premium_monthly"]);
      await vi.advanceTimersByTimeAsync(5000);
      await expect(answer).resolves.toEqual({});
    } finally {
      vi.useRealTimers();
    }
  });
});
