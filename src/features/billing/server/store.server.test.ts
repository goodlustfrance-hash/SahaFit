import { afterEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  $transaction: vi.fn(async (operations: unknown[]) => operations),
  storeSubscription: { upsert: vi.fn((args: unknown) => ({ upsert: args })), deleteMany: vi.fn((args: unknown) => ({ deleteMany: args })) },
}));
const env = vi.hoisted(() => ({
  NODE_ENV: "test",
  REVENUECAT_SECRET_KEY: "sk_test_secret",
  REVENUECAT_WEBHOOK_AUTH: "hook-secret",
  REVENUECAT_ANDROID_API_KEY: " goog_public ",
  REVENUECAT_IOS_API_KEY: undefined as string | undefined,
  REVENUECAT_API_BASE: undefined as string | undefined,
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma }));
vi.mock("@/env", () => ({ env }));

import { fetchStoreCustomer, isStoreWebhookAuthorized, storeApiKey, syncStoreSubscriptions } from "./store.server";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const answer = (subscriptions: Record<string, unknown>, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify({ subscriber: { subscriptions } }), { status }));

describe("store subscriptions sync (RevenueCat)", () => {
  it("reads the member's RevenueCat customer with the secret key and keeps their SahaFit subscriptions", async () => {
    const fetchMock = answer({
      sahafit_premium_yearly: { store: "play_store", period_type: "normal", expires_date: "2099-01-01T00:00:00Z" },
      other_game_gems: { store: "play_store", expires_date: "2099-01-01T00:00:00Z" },
    });
    vi.stubGlobal("fetch", fetchMock);
    expect(await syncStoreSubscriptions("user 1")).toBe(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.revenuecat.com/v1/subscribers/user%201");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk_test_secret");
    expect(prisma.storeSubscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_store_productId: { userId: "user 1", store: "play_store", productId: "sahafit_premium_yearly" } },
        create: expect.objectContaining({ userId: "user 1", plan: "premium_yearly", status: "active" }),
      }),
    );
    // What RevenueCat no longer lists for this member (moved to another account) goes
    expect(prisma.storeSubscription.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user 1", NOT: [{ store: "play_store", productId: "sahafit_premium_yearly" }] },
    });
  });

  it("removes every store subscription of a member RevenueCat has none for, and fails when RevenueCat does", async () => {
    vi.stubGlobal("fetch", answer({}));
    expect(await syncStoreSubscriptions("user-2")).toBe(0);
    expect(prisma.storeSubscription.deleteMany).toHaveBeenCalledWith({ where: { userId: "user-2" } });

    vi.stubGlobal("fetch", answer({}, 500));
    await expect(syncStoreSubscriptions("user-2")).rejects.toThrow("RevenueCat answered 500");
  });

  it("reads the one-time purchases (AI credit packs) with the subscriptions", async () => {
    const purchases = { sahafit_credits_100: [{ id: "rc1", store_transaction_id: "GPA.1", store: "play_store" }] };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ subscriber: { subscriptions: {}, non_subscriptions: purchases } }))));
    expect(await fetchStoreCustomer("u1")).toEqual({ subscriptions: {}, nonSubscriptions: purchases });
    vi.stubGlobal("fetch", answer({}));
    expect(await fetchStoreCustomer("u1")).toEqual({ subscriptions: {}, nonSubscriptions: {} });
  });

  it("accepts the webhook only with the shared secret, with or without Bearer", () => {
    expect(isStoreWebhookAuthorized("hook-secret")).toBe(true);
    expect(isStoreWebhookAuthorized("Bearer hook-secret")).toBe(true);
    expect(isStoreWebhookAuthorized("hook-secreT")).toBe(false);
    expect(isStoreWebhookAuthorized("")).toBe(false);
    expect(isStoreWebhookAuthorized(null)).toBe(false);
  });

  it("hands each app its public key", () => {
    expect(storeApiKey("android")).toBe("goog_public");
    expect(storeApiKey("ios")).toBeNull();
  });
});
