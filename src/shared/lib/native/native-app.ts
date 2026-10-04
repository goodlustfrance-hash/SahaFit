import { Capacitor } from "@capacitor/core";

import type { NativePlatform } from "./store-app";

/**
 * SahaFit inside the store app (Capacitor, capacitor.config.ts): the pages of saha-fit.com run in the app's WebView
 * and reach the native plugins through the bridge the app injects. Everything here answers "no" on the website and
 * during the server render. The server reads the app from its user agent (store-app.ts).
 */

export type { NativePlatform } from "./store-app";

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

/**
 * Native push can be registered: only in an app build made with its Firebase config (the app then says
 * "SahaFitPush/fcm" in its user agent). Without it the push plugin would stop the Android app, and the iOS app would get
 * an Apple token that the server, which sends through Firebase, cannot use (docs/app-ios.md).
 */
export function hasNativePush(userAgent: string = typeof navigator === "undefined" ? "" : navigator.userAgent): boolean {
  return nativePlatform() !== null && /\bSahaFitPush\/fcm\b/.test(userAgent);
}
