import { storeCreditPurchases } from "../model/store-credits";
import { grantCredits } from "./credits.server";

import type { RevenueCatPurchase } from "@/features/billing/model/store";

import { prisma } from "@/shared/lib/prisma";
import { fetchStoreCustomer, syncStoreSubscriptions } from "@/features/billing/server/store.server";

/**
 * AI credits bought in the store apps: consumable products (sahafit_credits_100, _300, _1000) that RevenueCat lists in
 * the member's `non_subscriptions`. Each store transaction is credited once, to the member who bought it: a purchase
 * moved to another account by a restore is not credited again.
 */

/** Credits the member's store packs not credited yet; returns the credits added. */
export async function syncStoreCredits(userId: string, nonSubscriptions: Record<string, RevenueCatPurchase[]>): Promise<number> {
  const purchases = storeCreditPurchases(nonSubscriptions);
  if (purchases.length === 0) return 0;
  const known = await prisma.aiCreditPurchase.findMany({
    where: { externalId: { in: purchases.map((purchase) => purchase.externalId) } },
    select: { externalId: true },
  });
  const credited = new Set(known.map((purchase) => purchase.externalId));
  let added = 0;
  for (const purchase of purchases) {
    if (credited.has(purchase.externalId)) continue;
    const { store, externalId, pack, credits } = purchase;
    const outcome = await grantCredits({ userId, source: store, externalId, pack, credits });
    if (outcome === "granted") added += purchase.credits;
  }
  return added;
}

/** Everything the member bought in the store app, read once from RevenueCat: subscriptions, then AI credits. */
export async function syncStorePurchases(userId: string): Promise<{ subscriptions: number; credits: number }> {
  const customer = await fetchStoreCustomer(userId);
  const subscriptions = await syncStoreSubscriptions(userId, customer);
  const credits = await syncStoreCredits(userId, customer.nonSubscriptions);
  return { subscriptions, credits };
}
