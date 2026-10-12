/**
 * The store app seen from the server (no Capacitor, no React): its id and its user agent. The pages of the app are the
 * website's, and capacitor.config.ts appends "SahaFitApp/android" (or ios) to the app's user agent.
 */

export type NativePlatform = "android" | "ios";

/** Package / bundle id of the app (capacitor.config.ts appId). */
export const SAHAFIT_APP_ID = "com.software4u.sahafit";

const APP_USER_AGENT = /\bSahaFitApp\/(android|ios)\b/;

/** The store app that sent this request, from its user agent; null for a browser. */
export function storeAppFromUserAgent(userAgent: string | null | undefined): NativePlatform | null {
  const match = userAgent ? APP_USER_AGENT.exec(userAgent) : null;
  return match ? (match[1] as NativePlatform) : null;
}

/**
 * The app whose purchases must go through its store, from the request's user agent: "ios" for the iPhone app only.
 * App Store rule 3.1.1: the iPhone app sells its subscriptions and AI credits through the App Store only, so it never
 * reaches Stripe nor shows the website's prices. The Android app is installed from saha-fit.com since the Google Play
 * account was closed: it pays with Stripe like the website (null, as for a browser). Where the question is only "is
 * this the app?", storeAppFromUserAgent answers.
 */
export function storeBillingPlatformFromUserAgent(userAgent: string | null | undefined): "ios" | null {
  return storeAppFromUserAgent(userAgent) === "ios" ? "ios" : null;
}
