import { DeleteAccountSection } from "./delete-account-section";

import { getAccess } from "@/features/billing/server/access.server";
import { LIVE_STATUSES } from "@/features/billing/model/access";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/** The account deletion of the profile page, with what happens to the member's subscription. */
export async function DeleteAccountCard() {
  const user = await serverAuth();
  if (!user?.email) return null;
  const access = await getAccess(user.id);
  const live = access.subscription && LIVE_STATUSES.includes(access.subscription.status) ? access.subscription : null;
  const store = live?.provider === "store" ? (live.store === "app_store" ? "App Store" : "Google Play") : null;
  return <DeleteAccountSection email={user.email} storeSubscription={store} webSubscription={Boolean(live) && !store} />;
}
