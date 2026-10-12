import { describe, expect, it } from "vitest";

import { storeCreditPurchases } from "./store-credits";
import { messagesAvailable, packOfStoreProduct, packPrice } from "./credits";

describe("AI credit packs", () => {
  it("finds the pack of a store product, with or without Google Play's base plan", () => {
    expect(packOfStoreProduct("sahafit_credits_300")?.credits).toBe(300);
    expect(packOfStoreProduct("sahafit_credits_100:base")?.id).toBe("credits_100");
    expect(packOfStoreProduct("sahafit_premium_monthly")).toBeNull();
    expect(packOfStoreProduct(null)).toBeNull();
  });

  it("counts the Coach IA messages the credits pay for after today's", () => {
    expect(messagesAvailable(3, 10)).toBe(13);
    expect(messagesAvailable(0, 0)).toBe(0);
    expect(messagesAvailable(0, -4)).toBe(0);
    // Unlimited stays unlimited
    expect(messagesAvailable(null, 50)).toBeNull();
  });
});

describe("the price written on a pack", () => {
  const euros = (value: number) => `${value.toFixed(2)} €`;

  it("is the site's price in euros on the website and in the Android app", () => {
    expect(packPrice("credits_300", { inStore: false, storePrice: null, iosWithoutStore: false }, euros)).toBe("6.99 €");
  });

  it("is the App Store's own price in the iPhone app, none until it is read", () => {
    expect(packPrice("credits_100", { inStore: true, storePrice: "2,99 $", iosWithoutStore: false }, euros)).toBe("2,99 $");
    expect(packPrice("credits_100", { inStore: true, storePrice: null, iosWithoutStore: false }, euros)).toBeNull();
  });

  it("is never the website's price in the iPhone app without its store", () => {
    for (const pack of ["credits_100", "credits_300", "credits_1000"] as const) {
      expect(packPrice(pack, { inStore: false, storePrice: null, iosWithoutStore: true }, euros)).toBeNull();
    }
  });
});

describe("storeCreditPurchases", () => {
  it("keeps the credit packs bought in the stores, one per store transaction", () => {
    const purchases = storeCreditPurchases({
      sahafit_credits_100: [
        { id: "rc1", store_transaction_id: "GPA.1111", store: "play_store" },
        { id: "rc2", store_transaction_id: "GPA.2222", store: "play_store" },
      ],
      sahafit_credits_1000: [{ id: "rc3", store_transaction_id: "2000000123", store: "app_store", is_sandbox: true }],
    });
    expect(purchases).toEqual([
      { store: "play_store", externalId: "play_store:GPA.1111", pack: "credits_100", credits: 100 },
      { store: "play_store", externalId: "play_store:GPA.2222", pack: "credits_100", credits: 100 },
      { store: "app_store", externalId: "app_store:2000000123", pack: "credits_1000", credits: 1000 },
    ]);
  });

  it("leaves out other products, other stores and purchases without an id", () => {
    expect(
      storeCreditPurchases({
        other_game_gems: [{ id: "rc1", store_transaction_id: "GPA.1", store: "play_store" }],
        sahafit_credits_300: [
          { id: "rc2", store_transaction_id: "x", store: "stripe" },
          { id: null, store_transaction_id: null, store: "app_store" },
        ],
        sahafit_credits_100: null,
      }),
    ).toEqual([]);
  });

  it("falls back on RevenueCat's id when the store's is missing", () => {
    expect(storeCreditPurchases({ sahafit_credits_300: [{ id: "rc9", store: "app_store" }] })[0]?.externalId).toBe("app_store:rc9");
  });
});
