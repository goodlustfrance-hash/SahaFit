import { useSyncExternalStore } from "react";
import { createAuthClient } from "better-auth/react";
import { adminClient, customSessionClient, inferAdditionalFields } from "better-auth/client/plugins";
import { kOnlineManager } from "better-auth/client";

import type { OnlineManager } from "better-auth/client";

import { getServerUrl } from "@/shared/lib/server-url";
import { auth } from "@/features/auth/lib/better-auth";

/**
 * better-auth 1.6 asks the server for the session again each time the page comes back online, with no option to turn
 * that off, and every request reads the database twice (customSession) and wakes it up. 1.2.9 did not: this online
 * manager still tells the client whether the device is online (no request is made offline) but announces no change.
 * RunBackgroundServices asks again itself when its session request had failed.
 */
const quietOnlineManager: OnlineManager = {
  get isOnline() {
    return typeof navigator === "undefined" || navigator.onLine !== false;
  },
  setOnline: () => undefined,
  subscribe: () => () => undefined,
  setup: () => () => undefined,
};
(globalThis as Record<symbol, unknown>)[kOnlineManager] = quietOnlineManager;

export const authClient = createAuthClient({
  /** The base URL of the server (optional if you're using the same domain) */
  baseURL: getServerUrl(),
  // Nor each time the page is shown again (better-auth 1.6 does it by default, 1.2.9 did not): the session is read when a
  // page loads, after the account endpoints that change it, and again by RunBackgroundServices when its request failed
  sessionOptions: { refetchOnWindowFocus: false },
  plugins: [adminClient(), customSessionClient<typeof auth>(), inferAdditionalFields<typeof auth>()],
});

const noSubscription = () => () => {};

export const useIsAdmin = () => {
  const { data: sessionData, isPending: isSessionLoading } = useSession();
  // The server renders without the session: false while the page hydrates, so its HTML matches (the admin tab and
  // menu items appear right after, instead of React throwing the whole page away on a mismatch)
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);
  return hydrated && !isSessionLoading && !!sessionData?.user?.role?.includes("admin");
};

export const { useSession } = authClient;
