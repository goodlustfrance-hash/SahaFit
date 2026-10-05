import { useSyncExternalStore } from "react";
import { createAuthClient } from "better-auth/react";
import { adminClient, customSessionClient, inferAdditionalFields } from "better-auth/client/plugins";

import { getServerUrl } from "@/shared/lib/server-url";
import { auth } from "@/features/auth/lib/better-auth";

export const authClient = createAuthClient({
  /** The base URL of the server (optional if you're using the same domain) */
  baseURL: getServerUrl(),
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
