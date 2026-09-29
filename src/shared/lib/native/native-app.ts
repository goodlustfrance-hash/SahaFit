import { useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";

/**
 * SahaFit inside the store app (Capacitor, capacitor.config.ts): the pages of saha-fit.com run in the app's WebView
 * and reach the native plugins through the bridge the app injects. Everything here answers "no" on the website.
 */

export type NativePlatform = "android" | "ios";

/** The page runs inside the SahaFit app (never during the server render). */
export function isNativeApp(): boolean {
  try {
    return typeof window !== "undefined" && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function nativePlatform(): NativePlatform | null {
  if (!isNativeApp()) return null;
  const platform = Capacitor.getPlatform();
  return platform === "android" || platform === "ios" ? platform : null;
}

/** "SahaFitApp/android" at the end of the app's user agent (capacitor.config.ts appendUserAgent). */
const APP_USER_AGENT = /\bSahaFitApp\/(android|ios)\b/;

/** Server side (or before the bridge is read): the store app that sent this request, from its user agent. */
export function storeAppFromUserAgent(userAgent: string | null | undefined): NativePlatform | null {
  const match = userAgent ? APP_USER_AGENT.exec(userAgent) : null;
  return match ? (match[1] as NativePlatform) : null;
}

/**
 * Native push can be registered: always on iOS, and on Android only in a build made with its Firebase config (the app
 * then says "SahaFitPush/fcm" in its user agent). Without it the push plugin would stop the app.
 */
export function hasNativePush(userAgent: string = typeof navigator === "undefined" ? "" : navigator.userAgent): boolean {
  const platform = nativePlatform();
  if (platform === "ios") return true;
  return platform === "android" && /\bSahaFitPush\/fcm\b/.test(userAgent);
}

const subscribe = () => () => undefined;

/** isNativeApp() for a component: false in the server render and the first client render, then the real answer. */
export function useIsNativeApp(): boolean {
  return useSyncExternalStore(subscribe, isNativeApp, () => false);
}
