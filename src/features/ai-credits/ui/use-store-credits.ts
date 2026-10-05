"use client";

import { useCallback, useEffect, useState } from "react";

import { AI_CREDIT_PACK_IDS, AI_CREDIT_PACKS, packOfStoreProduct } from "../model/credits";

import type { PRODUCT_CATEGORY, PurchasesStoreProduct } from "@revenuecat/purchases-capacitor";
import type { StoreContext } from "@/features/billing/ui/use-store-purchases";
import type { AiCreditPackId } from "../model/credits";

import { purchaseErrorDetail, purchaseFailure, purchasesFor } from "@/features/billing/ui/use-store-purchases";

/**
 * AI credit packs in the store app: consumable products of Google Play and the App Store, read and bought through
 * RevenueCat's plugin. After a purchase the server reads it back from RevenueCat and credits the member once.
 */

export type StoreCreditsOutcome =
  | { status: "done"; credits: number | null }
  | { status: "cancelled" | "pending" }
  /** detail: RevenueCat's code and the store's reason, shown so the cause can be found */
  | { status: "error"; detail: string };

interface State {
  status: "loading" | "ready" | "unavailable";
  products: Partial<Record<AiCreditPackId, PurchasesStoreProduct>>;
}

/** The server reads the member's store purchases again; the new balance, null when it could not. */
async function syncServer(): Promise<number | null> {
  const response = await fetch("/api/billing/store/sync", { method: "POST", credentials: "same-origin" }).catch(() => null);
  if (!response?.ok) return null;
  const body = (await response.json().catch(() => null)) as { credits?: unknown } | null;
  return typeof body?.credits === "number" ? body.credits : null;
}

export function useStoreCredits(store: StoreContext | null) {
  const apiKey = store?.apiKey ?? null;
  const userId = store?.userId ?? null;
  const [state, setState] = useState<State>({ status: apiKey && userId ? "loading" : "unavailable", products: {} });

  useEffect(() => {
    if (!apiKey || !userId) return;
    let cancelled = false;
    (async () => {
      const { Purchases } = await purchasesFor(apiKey, userId);
      const { products } = await Purchases.getProducts({
        productIdentifiers: AI_CREDIT_PACK_IDS.map((id) => AI_CREDIT_PACKS[id].storeProductId),
        // Consumables (ignored on iOS, which tells them apart itself)
        type: "NON_SUBSCRIPTION" as PRODUCT_CATEGORY,
      });
      const byPack: State["products"] = {};
      for (const product of products) {
        const pack = packOfStoreProduct(product.identifier);
        if (pack) byPack[pack.id] = product;
      }
      if (!cancelled) setState({ status: Object.keys(byPack).length > 0 ? "ready" : "unavailable", products: byPack });
    })().catch(() => {
      if (!cancelled) setState({ status: "unavailable", products: {} });
    });
    return () => {
      cancelled = true;
    };
  }, [apiKey, userId]);

  const buy = useCallback(
    async (pack: AiCreditPackId): Promise<StoreCreditsOutcome> => {
      const product = state.products[pack];
      if (!apiKey || !userId || !product) return { status: "error", detail: product ? "NOT_SIGNED_IN" : "PRODUCT_NOT_LOADED" };
      try {
        const { Purchases } = await purchasesFor(apiKey, userId);
        await Purchases.purchaseStoreProduct({ product });
      } catch (error) {
        const failure = purchaseFailure(error);
        return failure === "error" ? { status: "error", detail: purchaseErrorDetail(error) } : { status: failure };
      }
      return { status: "done", credits: await syncServer() };
    },
    [apiKey, userId, state.products],
  );

  return { ...state, buy };
}
