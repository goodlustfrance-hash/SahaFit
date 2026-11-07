import type { NativePlatform } from "@/shared/lib/native/store-app";
import type { SubscriptionState } from "@/features/billing/model/access";

import { SAHAFIT_APP_ID } from "@/shared/lib/native/store-app";

export type StoreName = "App Store" | "Google Play";

/** What the deletion dialog says about the subscription in force. */
export type SubscriptionNotice =
  /** Bought on the website: cancelled with the account. */
  | { kind: "web" }
  /** Bought in a store: the member cancels it there. */
  | { kind: "store"; store: StoreName; manageUrl: string }
  /** Bought in the other platform's store, which the iPhone app must not name: on the other phone. */
  | { kind: "other_store" }
  /** Bought in a store the Galaxy Store build must not name (any store): where it was bought, maybe on this phone. */
  | { kind: "unnamed_store" };

const STORE_OF_APP: Record<NativePlatform, StoreName> = { ios: "App Store", android: "Google Play" };

const MANAGE_URL: Record<StoreName, string> = {
  "Google Play": `https://play.google.com/store/account/subscriptions?package=${SAHAFIT_APP_ID}`,
  "App Store": "https://apps.apple.com/account/subscriptions",
};

export interface SubscriptionNoticeOptions {
  /**
   * The Galaxy Store build of the Android app (isGalaxyStoreApp): it names no other store, so any store subscription
   * is cancelled "where it was bought", without the store's name or link (Samsung rule 1.3.7: no other app store
   * promoted).
   */
  hideStores?: boolean;
}

/**
 * `app`: the store app that sells through its store (storeBillingPlatformFromUserAgent: the iPhone app), null on the
 * website and in the Android app, which pays with Stripe like it. The iPhone app never names Google Play (App Store
 * guideline 2.3.10: no other mobile platform).
 */
export function subscriptionNotice(
  subscription: Pick<SubscriptionState, "provider" | "store"> | null,
  app: NativePlatform | null,
  { hideStores = false }: SubscriptionNoticeOptions = {},
): SubscriptionNotice | null {
  if (!subscription) return null;
  if (subscription.provider !== "store") return { kind: "web" };
  if (hideStores) return { kind: "unnamed_store" };
  const store: StoreName = subscription.store === "app_store" ? "App Store" : "Google Play";
  if (app && STORE_OF_APP[app] !== store) return { kind: "other_store" };
  return { kind: "store", store, manageUrl: MANAGE_URL[store] };
}
