import { timingSafeEqual } from "node:crypto";

import { storeSubscriptionRows } from "../model/store";

import type { RevenueCatPurchase, RevenueCatSubscription } from "../model/store";

import { prisma } from "@/shared/lib/prisma";
import { env } from "@/env";

/**
 * Subscriptions bought in the store app, copied from RevenueCat (its REST API, secret key REVENUECAT_SECRET_KEY). The
 * app configures RevenueCat with the member's id, so a RevenueCat customer is a SahaFit member. Called by the webhook
 * (renewals, cancellations, refunds, transfers) and by the app right after a purchase or a restore.
 */

const apiBase = () => (env.NODE_ENV !== "production" && env.REVENUECAT_API_BASE ? env.REVENUECAT_API_BASE : "https://api.revenuecat.com").replace(/\/$/, "");

export function storeBillingConfigured(): boolean {
  return Boolean(env.REVENUECAT_SECRET_KEY);
}

/** The public RevenueCat key of the app of this platform (handed to the app), null when not set. */
export function storeApiKey(platform: "android" | "ios"): string | null {
  return (platform === "android" ? env.REVENUECAT_ANDROID_API_KEY : env.REVENUECAT_IOS_API_KEY)?.trim() || null;
}

export class StoreBillingError extends Error {}

/** What RevenueCat knows of a member: subscriptions, and one-time purchases by product id. */
export interface StoreCustomer {
  subscriptions: Record<string, RevenueCatSubscription>;
  nonSubscriptions: Record<string, RevenueCatPurchase[]>;
}

/** The member's RevenueCat customer (empty for a member who never bought in the app). */
export async function fetchStoreCustomer(userId: string): Promise<StoreCustomer> {
  const key = env.REVENUECAT_SECRET_KEY?.trim();
  if (!key) throw new StoreBillingError("REVENUECAT_SECRET_KEY is not set");
  const response = await fetch(`${apiBase()}/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new StoreBillingError(`RevenueCat answered ${response.status}`);
  const body = (await response.json()) as {
    subscriber?: { subscriptions?: Record<string, RevenueCatSubscription>; non_subscriptions?: Record<string, RevenueCatPurchase[]> };
  };
  return { subscriptions: body.subscriber?.subscriptions ?? {}, nonSubscriptions: body.subscriber?.non_subscriptions ?? {} };
}

/**
 * Copies the member's store subscriptions from RevenueCat (`customer` when it was just read). The ones RevenueCat no
 * longer lists for them (moved to another account by a restore) are removed. Returns the number of subscriptions kept.
 */
export async function syncStoreSubscriptions(userId: string, customer?: StoreCustomer): Promise<number> {
  const { subscriptions } = customer ?? (await fetchStoreCustomer(userId));
  const rows = storeSubscriptionRows(subscriptions, new Date());
  const kept = rows.map(({ store, productId }) => ({ store, productId }));
  await prisma.$transaction([
    ...rows.map((row) =>
      prisma.storeSubscription.upsert({
        where: { userId_store_productId: { userId, store: row.store, productId: row.productId } },
        create: { userId, ...row },
        update: row,
      }),
    ),
    prisma.storeSubscription.deleteMany({ where: kept.length > 0 ? { userId, NOT: kept } : { userId } }),
  ]);
  return rows.length;
}

/** The webhook's Authorization header is the secret set in RevenueCat (with or without "Bearer "). */
export function isStoreWebhookAuthorized(header: string | null): boolean {
  const expected = env.REVENUECAT_WEBHOOK_AUTH?.trim();
  if (!expected || !header) return false;
  const given = header.trim().replace(/^Bearer\s+/i, "");
  const a = Buffer.from(given);
  const b = Buffer.from(expected.replace(/^Bearer\s+/i, ""));
  return a.length === b.length && timingSafeEqual(a, b);
}
