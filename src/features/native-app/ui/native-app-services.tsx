"use client";

import { useEffect } from "react";
import { SystemBars, SystemBarsStyle } from "@capacitor/core";

import { hasNativePush, isNativeApp } from "@/shared/lib/native/native-app";
import { startNativePush } from "@/features/push/ui/native-push";
import { finishAppGoogleSignIn } from "@/features/auth/ui/app-google-sign-in";
import { useSession } from "@/features/auth/lib/auth-client";

/**
 * Services of the store app, mounted once in the root layout (renders nothing, does nothing on the website):
 * - the status bar icons follow the site's theme (light icons on the dark theme, dark icons on the light one);
 * - a tapped notification opens its page, and the phone's notification token is sent again at each start;
 * - the end of a Google sign-in in the Chrome tab (Android opens the app with its one-time token) signs the app in.
 */
export function NativeAppServices() {
  const { data } = useSession();
  const signedIn = Boolean(data?.user?.id);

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
    import("@capacitor/app")
      .then(async ({ App }) => {
        // Opened by the Chrome tab while closed: the address is the launch one; while open: an appUrlOpen event
        const launch = await App.getLaunchUrl().catch(() => undefined);
        if (launch?.url) finishAppGoogleSignIn(launch.url);
        const handle = await App.addListener("appUrlOpen", ({ url }) => finishAppGoogleSignIn(url));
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
