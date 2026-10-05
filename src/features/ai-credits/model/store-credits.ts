import { packOfStoreProduct } from "./credits";

import type { RevenueCatPurchase, Store } from "@/features/billing/model/store";
import type { AiCreditPackId } from "./credits";

import { isStore } from "@/features/billing/model/store";

export interface StoreCreditPurchase {
  store: Store;
  /** "play_store:GPA.1234…" or "app_store:2000000…": the store's own transaction id, one credit grant each. */
  externalId: string;
  pack: AiCreditPackId;
  credits: number;
}

/**
 * The AI credit packs among the member's one-time store purchases (RevenueCat's `non_subscriptions`, by product id).
 * Other products and stores are left out, and so is a purchase without a transaction id (it could not be told apart).
 */
export function storeCreditPurchases(nonSubscriptions: Record<string, RevenueCatPurchase[] | null | undefined>): StoreCreditPurchase[] {
  const purchases: StoreCreditPurchase[] = [];
  for (const [productId, transactions] of Object.entries(nonSubscriptions)) {
    const pack = packOfStoreProduct(productId);
    if (!pack || !Array.isArray(transactions)) continue;
    for (const transaction of transactions) {
      const id = transaction?.store_transaction_id || transaction?.id;
      if (!id || !isStore(transaction.store)) continue;
      purchases.push({ store: transaction.store, externalId: `${transaction.store}:${id}`, pack: pack.id, credits: pack.credits });
    }
  }
  return purchases;
}
