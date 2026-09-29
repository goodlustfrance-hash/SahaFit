"use client";

import { useEffect } from "react";
import { SystemBars, SystemBarsStyle } from "@capacitor/core";

import { hasNativePush, isNativeApp } from "@/shared/lib/native/native-app";
import { startNativePush } from "@/features/push/ui/native-push";
import { useSession } from "@/features/auth/lib/auth-client";

/**
 * Services of the store app, mounted once in the root layout (renders nothing, does nothing on the website):
 * - the status bar icons follow the site's theme (light icons on the dark theme, dark icons on the light one);
 * - a tapped notification opens its page, and the phone's notification token is sent again at each start.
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
