import { headers } from "next/headers";

import { subscriptionNotice } from "../model/subscription-notice";
import { DeleteAccountSection } from "./delete-account-section";

import { isGalaxyStoreApp, storeBillingPlatformFromUserAgent } from "@/shared/lib/native/store-app";
import { getAccess } from "@/features/billing/server/access.server";
import { LIVE_STATUSES } from "@/features/billing/model/access";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/**
 * The account deletion of the profile page, with what happens to the member's subscription. Only the iPhone app gets the
 * store's wording: the Android app pays with Stripe and reads the website's. The Galaxy Store build names no store at
 * all, so an App Store or old Google Play subscription is cancelled "where it was bought" there (Samsung rule 1.3.7).
 */
export async function DeleteAccountCard() {
  const user = await serverAuth();
  if (!user?.email) return null;
  const [access, requestHeaders] = await Promise.all([getAccess(user.id), headers()]);
  const live = access.subscription && LIVE_STATUSES.includes(access.subscription.status) ? access.subscription : null;
  const userAgent = requestHeaders.get("user-agent");
  const app = storeBillingPlatformFromUserAgent(userAgent);
  const subscription = subscriptionNotice(live, app, { hideStores: isGalaxyStoreApp(userAgent) });
  return <DeleteAccountSection email={user.email} inApp={app !== null} subscription={subscription} />;
}
