import { Capacitor } from "@capacitor/core";

import { isGalaxyStoreApp, type NativePlatform } from "./store-app";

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

/**
 * The page runs in the Galaxy Store build of the Android app ("SahaFitStore/galaxy" in its user agent, store-app.ts):
 * no APK update, no download page, no other store named. The server decides the same from the request's user agent
 * (isGalaxyStoreApp); this answers the components that render only in the browser, such as the update banner.
 */
export function isGalaxyStoreBuild(userAgent: string = typeof navigator === "undefined" ? "" : navigator.userAgent): boolean {
  return nativePlatform() === "android" && isGalaxyStoreApp(userAgent);
}
