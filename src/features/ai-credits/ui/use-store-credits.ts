"use client";

import { useCallback, useEffect, useState } from "react";

import { AI_CREDIT_PACK_IDS, AI_CREDIT_PACKS, packOfStoreProduct } from "../model/credits";

import type { PRODUCT_CATEGORY, PurchasesStoreProduct } from "@revenuecat/purchases-capacitor";
import type { StoreContext } from "@/features/billing/ui/use-store-purchases";
import type { AiCreditPackId } from "../model/credits";

import { purchaseErrorDetail, purchaseFailure, purchasesFor } from "@/features/billing/ui/use-store-purchases";

/**
 * AI credit packs in the iPhone app: consumable products of the App Store, read and bought through RevenueCat's plugin.
 * After a purchase the server reads it back from RevenueCat and credits the member once. The Android app buys them with
 * Stripe, like the website (it is never handed a store context, and purchasesFor refuses it).
 */

export type StoreCreditsOutcome =
  | { status: "done"; credits: number | null }
  | { status: "cancelled" | "pending" }
  /** detail: RevenueCat's code and the store's reason, logged so the cause can be found */
  | { status: "error"; detail: string };

interface State {
  status: "loading" | "ready" | "unavailable";
  products: Partial<Record<AiCreditPackId, PurchasesStoreProduct>>;
  /** Why some packs are missing (no RevenueCat key, products the store did not return, its error), logged for the setup */
  detail: string | null;
}

/** The store answers in a second or two: past this, the packs are said to be unavailable instead of loading forever. */
const PRODUCTS_TIMEOUT_MS = 20_000;

type PurchasesPlugin = Awaited<ReturnType<typeof purchasesFor>>["Purchases"];

/**
 * What the store says of this phone, for a pack it did not return: the country of the store account ("MA", "FR"; a
 * product is sold only where it is available) and whether the phone can pay in the store at all.
 */
async function storeAccountDetail(Purchases: PurchasesPlugin): Promise<string> {
  const settle = <T>(promise: Promise<T>) =>
    Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000))]).catch(() => null);
  const [storefront, payments] = await Promise.all([settle(Purchases.getStorefront()), settle(Purchases.canMakePayments())]);
  // Codes, not sentences: the line is read by whoever sets the store up, in any language
  const country = `store ${storefront?.countryCode || "?"}`;
  const billing = `billing ${payments === null ? "?" : payments.canMakePayments ? "OK" : "NO"}`;
  return `${country} · ${billing}`;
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
  const [state, setState] = useState<State>(() =>
    apiKey && userId
      ? { status: "loading", products: {}, detail: null }
      : { status: "unavailable", products: {}, detail: apiKey ? "NOT_SIGNED_IN" : "NO_REVENUECAT_KEY" },
  );

  useEffect(() => {
    if (!apiKey || !userId) return;
    let cancelled = false;
    const wanted = AI_CREDIT_PACK_IDS.map((id) => AI_CREDIT_PACKS[id].storeProductId);
    const load = (async () => {
      const { Purchases } = await purchasesFor(apiKey, userId);
      const { products } = await Purchases.getProducts({
        productIdentifiers: wanted,
        // Consumables (ignored on iOS, which tells them apart itself)
        type: "NON_SUBSCRIPTION" as PRODUCT_CATEGORY,
      });
      // Some packs missing: the store account's country and payment ability say why
      const account = products.length < wanted.length ? await storeAccountDetail(Purchases) : null;
      return { products, account };
    })();
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("TIMEOUT")), PRODUCTS_TIMEOUT_MS));
    Promise.race([load, timeout])
      .then(({ products, account }) => {
        const byPack: State["products"] = {};
        for (const product of products) {
          const pack = packOfStoreProduct(product.identifier);
          if (pack) byPack[pack.id] = product;
        }
        // "1/3 · sahafit_credits_300, sahafit_credits_1000": the products the store did not return
        const missing = AI_CREDIT_PACK_IDS.filter((id) => !byPack[id]).map((id) => AI_CREDIT_PACKS[id].storeProductId);
        const detail =
          missing.length > 0 ? [`${wanted.length - missing.length}/${wanted.length}`, missing.join(", "), account].filter(Boolean).join(" · ") : null;
        if (!cancelled) setState({ status: Object.keys(byPack).length > 0 ? "ready" : "unavailable", products: byPack, detail });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: "unavailable", products: {}, detail: purchaseErrorDetail(error) });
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
