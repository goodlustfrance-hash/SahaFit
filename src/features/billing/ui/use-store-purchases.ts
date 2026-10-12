"use client";

import { useCallback, useEffect, useState } from "react";

import { productsWithTrial, storeOffersFrom, withTrialEligibility } from "../model/store-offers";

import type { PurchasesPackage } from "@revenuecat/purchases-capacitor";
import type { IntroEligibility, StoreOffers } from "../model/store-offers";
import type { PlanKey } from "../model/plans";

import { nativePlatform } from "@/shared/lib/native/native-app";

/**
 * Purchases in the iPhone app (App Store) through RevenueCat's plugin. RevenueCat is configured with the member's id, so
 * what they buy is theirs on every device and on the website; the server reads it back from RevenueCat
 * (/api/billing/store/sync right after, the webhook for what follows). The Android app never configures RevenueCat: it
 * is installed from saha-fit.com since the Google Play account was closed, and pays with Stripe like the website
 * (storeBillingPlatformFromUserAgent). Store subscriptions bought earlier on Google Play are still read by the server.
 */

/** Only the iPhone app sells through its store. */
export type StorePlatform = "ios";

export interface StoreContext {
  platform: StorePlatform;
  /** Public RevenueCat key of this app, null when the server has none (offers unavailable). */
  apiKey: string | null;
  /** The signed-in member, null for a visitor (who is sent to sign-up first). */
  userId: string | null;
}

export type StoreOutcome = "done" | "cancelled" | "pending" | "nothing" | "error";

export { storeName } from "../model/store";

/** Where an App Store subscription is managed when RevenueCat gives no address. */
const FALLBACK_MANAGEMENT_URL = "https://apps.apple.com/account/subscriptions";

type PurchasesModule = typeof import("@revenuecat/purchases-capacitor");
let purchasesModule: Promise<PurchasesModule> | null = null;
let signedInAs: Promise<void> | null = null;
let signedInUser: string | null | undefined;

/**
 * The plugin, configured for this member (the native SDK stays configured across pages: logIn switches account). A
 * visitor gets an anonymous RevenueCat user, only to read the prices: buying needs an account, and signing in moves
 * the SDK to the member. The plugin comes back inside an object: Capacitor's plugin proxy answers every property,
 * "then" included, so a promise resolved with the plugin itself would wait for it forever.
 */
export async function purchasesFor(apiKey: string, userId: string | null): Promise<Pick<PurchasesModule, "Purchases">> {
  // Never a Google Play purchase: the Android app pays with Stripe, even if a page handed it a store context
  if (nativePlatform() === "android") throw new Error("NO_STORE_BILLING_ON_ANDROID");
  purchasesModule ??= import("@revenuecat/purchases-capacitor");
  const { Purchases } = await purchasesModule;
  if (signedInUser !== userId || !signedInAs) {
    signedInUser = userId;
    signedInAs = (async () => {
      const { isConfigured } = await Purchases.isConfigured();
      if (!isConfigured) await Purchases.configure(userId ? { apiKey, appUserID: userId } : { apiKey });
      else if (userId) await Purchases.logIn({ appUserID: userId });
    })();
    signedInAs.catch(() => {
      signedInAs = null;
    });
  }
  await signedInAs;
  return { Purchases };
}

const errorCode = (error: unknown) => String((error as { code?: unknown } | null)?.code ?? "");
/** RevenueCat's PURCHASE_CANCELLED_ERROR and PAYMENT_PENDING_ERROR. */
const CANCELLED = "1";
const PENDING = "20";

/**
 * What RevenueCat said about a failed purchase, short enough for the screen: its readable code, its number and the
 * store's own reason ("INVALID_CREDENTIALS_ERROR · #11 · …"). The plugin rejects with { code, message, data }.
 */
export function purchaseErrorDetail(error: unknown): string {
  type Rejection = { code?: unknown; message?: unknown; data?: { readableErrorCode?: unknown; underlyingErrorMessage?: unknown } };
  const failure = (error ?? {}) as Rejection;
  const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value).trim() : "");
  const readable = text(failure.data?.readableErrorCode);
  const code = text(failure.code);
  const reason = text(failure.data?.underlyingErrorMessage) || text(failure.message);
  const detail = [readable, code && `#${code}`, reason].filter(Boolean).join(" · ");
  return (detail || "UNKNOWN").slice(0, 200);
}

/** What a failed store purchase means for the member: they closed the sheet, the payment is pending, or an error. */
export function purchaseFailure(error: unknown): "cancelled" | "pending" | "error" {
  if (errorCode(error) === CANCELLED) return "cancelled";
  if (errorCode(error) === PENDING) return "pending";
  return "error";
}

type PurchasesPlugin = Awaited<ReturnType<typeof purchasesFor>>["Purchases"];

/** StoreKit answers at once; past this, the eligibility is unknown and no trial is promised. */
const ELIGIBILITY_TIMEOUT_MS = 5000;

/**
 * Apple's answer on the free trials of these App Store products for the phone's Apple Account. Empty when there is
 * nothing to ask, or when Apple does not answer in time or fails: an unknown eligibility promises no trial.
 */
export async function introEligibility(
  Purchases: Pick<PurchasesPlugin, "checkTrialOrIntroductoryPriceEligibility">,
  productIdentifiers: string[],
): Promise<IntroEligibility> {
  if (productIdentifiers.length === 0) return {};
  const timeout = new Promise<IntroEligibility>((resolve) => setTimeout(() => resolve({}), ELIGIBILITY_TIMEOUT_MS));
  const answer = Purchases.checkTrialOrIntroductoryPriceEligibility({ productIdentifiers }).catch((): IntroEligibility => ({}));
  return Promise.race([answer, timeout]);
}

/** The server reads the member's store subscriptions again (and so their access). */
async function syncServer(): Promise<boolean> {
  const response = await fetch("/api/billing/store/sync", { method: "POST", credentials: "same-origin" }).catch(() => null);
  return Boolean(response?.ok);
}

interface State {
  status: "loading" | "ready" | "unavailable";
  offers: StoreOffers<PurchasesPackage>;
  managementUrl: string | null;
}

export function useStorePurchases(store: StoreContext | null) {
  const apiKey = store?.apiKey ?? null;
  const userId = store?.userId ?? null;
  const [state, setState] = useState<State>({ status: store && apiKey ? "loading" : "unavailable", offers: {}, managementUrl: null });

  const load = useCallback(async () => {
    if (!apiKey) return;
    // A visitor sees the prices too (nothing is bought before sign-up)
    const { Purchases } = await purchasesFor(apiKey, userId);
    const [offerings, info] = await Promise.all([Purchases.getOfferings(), userId ? Purchases.getCustomerInfo() : null]);
    const listed = storeOffersFrom(offerings.current?.availablePackages ?? []);
    // An App Store product shows its trial to every Apple Account: Apple says whether this one can still get it
    const offers = withTrialEligibility(listed, await introEligibility(Purchases, productsWithTrial(listed)));
    setState({
      status: Object.keys(offers).length > 0 ? "ready" : "unavailable",
      offers,
      managementUrl: info?.customerInfo.managementURL ?? null,
    });
  }, [apiKey, userId]);

  useEffect(() => {
    if (!store || !apiKey) return;
    let cancelled = false;
    load().catch(() => {
      if (!cancelled) setState((current) => ({ ...current, status: "unavailable" }));
    });
    return () => {
      cancelled = true;
    };
  }, [store, apiKey, load]);

  /** Buys the plan (a plan change too: the App Store replaces the current subscription of the group). */
  const buy = useCallback(
    async (plan: PlanKey): Promise<StoreOutcome> => {
      const offer = state.offers[plan];
      if (!apiKey || !userId || !offer) return "error";
      try {
        const { Purchases } = await purchasesFor(apiKey, userId);
        // An App Store plan change needs nothing more: the products share a subscription group
        await Purchases.purchasePackage({ aPackage: offer.pkg });
      } catch (error) {
        return purchaseFailure(error);
      }
      await syncServer();
      return "done";
    },
    [apiKey, userId, state.offers],
  );

  /** Store purchases made with this store account come back to the member (a new phone, a reinstall). */
  const restore = useCallback(async (): Promise<StoreOutcome> => {
    if (!apiKey || !userId) return "error";
    try {
      const { Purchases } = await purchasesFor(apiKey, userId);
      const { customerInfo } = await Purchases.restorePurchases();
      await syncServer();
      return customerInfo.activeSubscriptions.length > 0 ? "done" : "nothing";
    } catch {
      return "error";
    }
  }, [apiKey, userId]);

  const managementUrl = state.managementUrl ?? (store ? FALLBACK_MANAGEMENT_URL : null);
  return { ...state, managementUrl, buy, restore };
}
