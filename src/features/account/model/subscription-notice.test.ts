import { describe, expect, it } from "vitest";

import { subscriptionNotice } from "./subscription-notice";

const appStore = { provider: "store" as const, store: "app_store" };
const playStore = { provider: "store" as const, store: "play_store" };
const stripe = { provider: "stripe" as const, store: null };

describe("subscription notice of the account deletion", () => {
  it("says nothing without a subscription in force", () => {
    expect(subscriptionNotice(null, null)).toBeNull();
    expect(subscriptionNotice(null, "ios")).toBeNull();
  });

  it("cancels a website subscription with the account, Stripe being the default provider", () => {
    expect(subscriptionNotice(stripe, null)).toEqual({ kind: "web" });
    expect(subscriptionNotice({ store: null }, "ios")).toEqual({ kind: "web" });
  });

  it("names both stores on the website, with their management page", () => {
    expect(subscriptionNotice(appStore, null)).toEqual({
      kind: "store",
      store: "App Store",
      manageUrl: "https://apps.apple.com/account/subscriptions",
    });
    expect(subscriptionNotice(playStore, null)).toMatchObject({ kind: "store", store: "Google Play" });
    expect(subscriptionNotice(playStore, null)).toMatchObject({ manageUrl: expect.stringContaining("package=com.software4u.sahafit") });
  });

  it("names only the store of the platform in the store app", () => {
    expect(subscriptionNotice(appStore, "ios")).toMatchObject({ kind: "store", store: "App Store" });
    expect(subscriptionNotice(playStore, "android")).toMatchObject({ kind: "store", store: "Google Play" });
    // Never Google Play in the iPhone app, nor the App Store in the Android app
    expect(subscriptionNotice(playStore, "ios")).toEqual({ kind: "other_store" });
    expect(subscriptionNotice(appStore, "android")).toEqual({ kind: "other_store" });
  });
});
