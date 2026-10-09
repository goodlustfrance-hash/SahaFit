import { isPlanKey } from "./plans";

import type { NativePlatform } from "@/shared/lib/native/store-app";
import type { PlanKey } from "./plans";

/**
 * Subscriptions bought in the store app (Google Play, App Store) through RevenueCat. Pure: the server reads RevenueCat's
 * customer record (server/store.server.ts), this turns it into rows shaped like the Stripe ones, so the access rules
 * (model/access.ts) treat both the same way.
 *
 * Store product ids: "sahafit_" + the plan key (sahafit_premium_monthly, sahafit_coach_pro…), each with one base plan on
 * Google Play (RevenueCat then says "sahafit_premium_monthly:monthly"). docs/app-android.md lists them.
 */

export const STORE_PRODUCT_PREFIX = "sahafit_";

/** RevenueCat's stores that sell SahaFit subscriptions (its own Stripe integration is not used: Stripe is direct). */
export const STORES = ["play_store", "app_store"] as const;
export type Store = (typeof STORES)[number];

/** The store of the app on this platform, as members know it. Here and not in the client hook: server pages name it too. */
export const storeName = (platform: NativePlatform) => (platform === "ios" ? "App Store" : "Google Play");

/**
 * Seen in the store app (`platform`), a subscription bought on the website or in the other platform's store: the app
 * neither changes it nor names or links where it was bought (App Store guidelines 2.3.10 and 3.1.1). False on the
 * website (`platform` null). A store subscription of unknown store counts as the app's own.
 */
export function boughtOutsideApp(
  subscription: { provider: "stripe" | "store"; store: string | null },
  platform: NativePlatform | null,
): boolean {
  if (!platform) return false;
  if (subscription.provider !== "store") return true;
  const own: Store = platform === "ios" ? "app_store" : "play_store";
  return subscription.store !== null && subscription.store !== own;
}

/** "sahafit_premium_monthly" or "sahafit_premium_monthly:monthly" → "premium_monthly"; null for anything else. */
export function planOfStoreProduct(productId: string): PlanKey | null {
  const base = productId.split(":")[0];
  if (!base.startsWith(STORE_PRODUCT_PREFIX)) return null;
  const plan = base.slice(STORE_PRODUCT_PREFIX.length);
  return isPlanKey(plan) ? plan : null;
}

/** One entry of `subscriber.subscriptions` in RevenueCat's REST API (v1), keyed by product id. */
export interface RevenueCatSubscription {
  expires_date?: string | null;
  purchase_date?: string | null;
  /** normal, trial, intro, prepaid */
  period_type?: string | null;
  store?: string | null;
  is_sandbox?: boolean | null;
  unsubscribe_detected_at?: string | null;
  billing_issues_detected_at?: string | null;
  grace_period_expires_date?: string | null;
  refunded_at?: string | null;
}

/** One purchase of a consumable (AI credits) in `subscriber.non_subscriptions` of RevenueCat's REST API (v1). */
export interface RevenueCatPurchase {
  /** RevenueCat's id of the transaction */
  id?: string | null;
  store_transaction_id?: string | null;
  store?: string | null;
  purchase_date?: string | null;
  is_sandbox?: boolean | null;
}

export interface StoreSubscriptionRow {
  store: Store;
  productId: string;
  plan: PlanKey;
  /** trialing, active, past_due (payment issue inside the store's grace period), canceled */
  status: "trialing" | "active" | "past_due" | "canceled";
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  trialEnd: Date | null;
  sandbox: boolean;
}

const date = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const isStore = (value: string | null | undefined): value is Store => (STORES as readonly string[]).includes(value ?? "");

/** The member's store subscriptions of SahaFit plans, as rows. Other products and stores are left out. */
export function storeSubscriptionRows(subscriptions: Record<string, RevenueCatSubscription>, now: Date): StoreSubscriptionRow[] {
  const rows: StoreSubscriptionRow[] = [];
  for (const [productId, subscription] of Object.entries(subscriptions)) {
    const plan = planOfStoreProduct(productId);
    if (!plan || !isStore(subscription.store)) continue;
    const expires = date(subscription.expires_date);
    const grace = date(subscription.grace_period_expires_date);
    // Access lasts until the later of the paid period and the grace period of a failed renewal
    const accessUntil = grace && (!expires || grace > expires) ? grace : expires;
    const over = Boolean(subscription.refunded_at) || (accessUntil !== null && accessUntil.getTime() <= now.getTime());
    const status: StoreSubscriptionRow["status"] = over
      ? "canceled"
      : subscription.billing_issues_detected_at
        ? "past_due"
        : subscription.period_type === "trial"
          ? "trialing"
          : "active";
    rows.push({
      store: subscription.store,
      productId,
      plan,
      status,
      currentPeriodEnd: accessUntil,
      cancelAtPeriodEnd: !over && Boolean(subscription.unsubscribe_detected_at),
      trialEnd: subscription.period_type === "trial" ? expires : null,
      sandbox: Boolean(subscription.is_sandbox),
    });
  }
  return rows;
}

/** The member ids a RevenueCat webhook event concerns (anonymous RevenueCat ids are never SahaFit members). */
export function webhookUserIds(event: unknown): string[] {
  if (!event || typeof event !== "object") return [];
  const record = event as Record<string, unknown>;
  const ids = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value === "string" && value.length > 0 && value.length <= 200 && !value.startsWith("$RCAnonymousID")) ids.add(value);
  };
  add(record.app_user_id);
  add(record.original_app_user_id);
  for (const key of ["aliases", "transferred_from", "transferred_to"]) {
    const list = record[key];
    if (Array.isArray(list)) list.forEach(add);
  }
  return [...ids];
}
