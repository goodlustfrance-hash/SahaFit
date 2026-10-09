import { describe, expect, it } from "vitest";

import { boughtOutsideApp, planOfStoreProduct, storeSubscriptionRows, webhookUserIds } from "./store";

const NOW = new Date("2026-10-01T12:00:00Z");

describe("store subscriptions (RevenueCat)", () => {
  it("tells the store app which subscriptions it must neither change nor name", () => {
    const web = { provider: "stripe" as const, store: null };
    const apple = { provider: "store" as const, store: "app_store" };
    const google = { provider: "store" as const, store: "play_store" };
    expect([web, apple, google].map((subscription) => boughtOutsideApp(subscription, "ios"))).toEqual([true, false, true]);
    expect([web, apple, google].map((subscription) => boughtOutsideApp(subscription, "android"))).toEqual([true, true, false]);
    expect([web, apple, google].map((subscription) => boughtOutsideApp(subscription, null))).toEqual([false, false, false]);
    expect(boughtOutsideApp({ provider: "store", store: null }, "ios")).toBe(false);
  });

  it("reads the plan from the store product id, with or without the Google Play base plan", () => {
    expect(planOfStoreProduct("sahafit_premium_monthly")).toBe("premium_monthly");
    expect(planOfStoreProduct("sahafit_premium_yearly:yearly")).toBe("premium_yearly");
    expect(planOfStoreProduct("sahafit_coach_elite:monthly")).toBe("coach_elite");
    expect(planOfStoreProduct("sahafit_gold")).toBeNull();
    expect(planOfStoreProduct("premium_monthly")).toBeNull();
  });

  it("turns RevenueCat's record into rows shaped like Stripe's", () => {
    const rows = storeSubscriptionRows(
      {
        sahafit_premium_monthly: {
          store: "play_store",
          period_type: "trial",
          expires_date: "2026-10-02T12:00:00Z",
          is_sandbox: true,
          unsubscribe_detected_at: null,
        },
        sahafit_coach_pro: {
          store: "play_store",
          period_type: "normal",
          expires_date: "2026-10-20T00:00:00Z",
          unsubscribe_detected_at: "2026-09-30T00:00:00Z",
        },
        other_app_coins: { store: "play_store", expires_date: "2026-12-01T00:00:00Z" },
        sahafit_premium_yearly: { store: "stripe", expires_date: "2027-01-01T00:00:00Z" },
      },
      NOW,
    );
    expect(rows).toEqual([
      {
        store: "play_store",
        productId: "sahafit_premium_monthly",
        plan: "premium_monthly",
        status: "trialing",
        currentPeriodEnd: new Date("2026-10-02T12:00:00Z"),
        cancelAtPeriodEnd: false,
        trialEnd: new Date("2026-10-02T12:00:00Z"),
        sandbox: true,
      },
      {
        store: "play_store",
        productId: "sahafit_coach_pro",
        plan: "coach_pro",
        status: "active",
        currentPeriodEnd: new Date("2026-10-20T00:00:00Z"),
        cancelAtPeriodEnd: true,
        trialEnd: null,
        sandbox: false,
      },
    ]);
  });

  it("keeps access through the grace period of a failed renewal, then ends it; a refund ends it at once", () => {
    const failed = {
      store: "play_store",
      period_type: "normal",
      expires_date: "2026-09-30T00:00:00Z",
      billing_issues_detected_at: "2026-09-30T00:05:00Z",
      grace_period_expires_date: "2026-10-07T00:00:00Z",
    };
    expect(storeSubscriptionRows({ sahafit_premium_monthly: failed }, NOW)[0]).toMatchObject({
      status: "past_due",
      currentPeriodEnd: new Date("2026-10-07T00:00:00Z"),
    });
    expect(storeSubscriptionRows({ sahafit_premium_monthly: failed }, new Date("2026-10-08T00:00:00Z"))[0].status).toBe("canceled");
    const refunded = { store: "app_store", expires_date: "2026-10-30T00:00:00Z", refunded_at: "2026-10-01T00:00:00Z", unsubscribe_detected_at: "x" };
    expect(storeSubscriptionRows({ sahafit_premium_monthly: refunded }, NOW)[0]).toMatchObject({ status: "canceled", cancelAtPeriodEnd: false });
  });

  it("finds the members of a webhook event, transfers included, never anonymous ids", () => {
    expect(
      webhookUserIds({
        type: "TRANSFER",
        app_user_id: "user_a",
        original_app_user_id: "$RCAnonymousID:123",
        aliases: ["user_a", "$RCAnonymousID:123"],
        transferred_from: ["user_b"],
        transferred_to: ["user_a"],
      }),
    ).toEqual(["user_a", "user_b"]);
    expect(webhookUserIds(null)).toEqual([]);
    expect(webhookUserIds({ app_user_id: 42 })).toEqual([]);
  });
});
