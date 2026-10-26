"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useCurrentLocale } from "locales/client";
import { SystemBars, SystemBarsStyle } from "@capacitor/core";

import { hasNativePush, isNativeApp, nativePlatform } from "@/shared/lib/native/native-app";
import { startNativePush } from "@/features/push/ui/native-push";
import { takeLaunchReturnPath, unclaimedReturnPath } from "@/features/billing/ui/launch-return";
import { finishAppGoogleSignIn } from "@/features/auth/ui/app-google-sign-in";
import { useSession } from "@/features/auth/lib/auth-client";

/**
 * Services of the store app, mounted once in the root layout (renders nothing, does nothing on the website):
 * - the status bar icons follow the site's theme (light icons on the dark theme, dark icons on the light one);
 * - a tapped notification opens its page, and the phone's notification token is sent again at each start;
 * - the end of a Google sign-in in the Chrome tab (Android opens the app with its one-time token) signs the app in;
 * - Android app: a payment's deep link that no page waits for (Android closed the app while the Stripe tab was open)
 *   opens its outcome page, once.
 */
export function NativeAppServices() {
  const { data } = useSession();
  const signedIn = Boolean(data?.user?.id);
  const router = useRouter();
  const locale = useCurrentLocale();
  /** For the deep links, heard by a listener added once */
  const navigation = useRef({ router, locale });

  useEffect(() => {
    navigation.current = { router, locale };
  }, [router, locale]);

  useEffect(() => {
    if (!isNativeApp()) return;
    const root = document.documentElement;
    const apply = () => {
      const style = root.classList.contains("dark") ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
      SystemBars.setStyle({ style }).catch(() => undefined);
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isNativeApp()) return;
    let remove: () => void = () => undefined;
    let cancelled = false;
    // The iPhone app never gets there: it has no Stripe page
    const android = nativePlatform() === "android";
    const openPayment = (path: string | null) => {
      if (path) navigation.current.router.replace(path);
    };
    import("@capacitor/app")
      .then(async ({ App }) => {
        // Opened by the Chrome tab while closed: the address is the launch one; while open: an appUrlOpen event
        const launch = await App.getLaunchUrl().catch(() => undefined);
        if (launch?.url) {
          void finishAppGoogleSignIn(launch.url);
          // Never by an effect already cleaned up (React runs it twice in development)
          if (android && !cancelled) openPayment(takeLaunchReturnPath(launch.url, navigation.current.locale));
        }
        // One listener for both: Capacitor gives an event that came before any listener to the first one only. On a cold
        // start the launch address comes again as such an event: launch-return.ts opens a payment's page once for both
        const handle = await App.addListener("appUrlOpen", ({ url }) => {
          void finishAppGoogleSignIn(url);
          if (android) openPayment(unclaimedReturnPath(url, navigation.current.locale));
        });
        if (cancelled) void handle.remove();
        else remove = () => void handle.remove();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      remove();
    };
  }, []);

  useEffect(() => {
    if (!isNativeApp() || !hasNativePush()) return;
    let cleanup: () => void = () => undefined;
    let cancelled = false;
    startNativePush(signedIn)
      .then((stop) => {
        if (cancelled) stop();
        else cleanup = stop;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [signedIn]);

  return null;
}
