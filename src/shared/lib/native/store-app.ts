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
