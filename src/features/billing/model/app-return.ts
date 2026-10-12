import { locales } from "locales/types";

import type { Locale } from "locales/types";

import { APP_RETURN_URL } from "@/features/auth/lib/app-google-handoff";

/**
 * The way back into the Android app from Stripe. The app opens Stripe Checkout and the customer portal in a Chrome tab
 * (src/shared/lib/native/external-page.ts), where the member is usually not signed in: for a request of the app, Stripe
 * ends on APP_RETURN_PAGE, which needs no session, says how the payment went and opens the app again with its deep link
 * (com.software4u.sahafit://auth/billing?…, caught by the intent filter of the Google sign-in). Every address here is
 * built by the server from fixed values: nothing the client sends ever becomes a return address.
 */

/** What the member did in the tab: a subscription checkout, an AI credits checkout, or the customer portal. */
export type AppReturnKind = "checkout" | "credits" | "portal";
export type AppReturnStatus = "success" | "cancel";

export interface AppReturn {
  kind: AppReturnKind;
  /** Checkouts only: paid (or trial started), or left. The portal has a single way back. */
  status: AppReturnStatus | null;
  /** The Checkout session of a paid checkout: the app confirms it at once, as the website's return pages do. */
  sessionId: string | null;
}

/** The page Stripe ends on for the Android app (app/api/billing/app-return/route.ts). */
export const APP_RETURN_PAGE = "/api/billing/app-return";
/** The deep link back from Stripe: its path tells it from the end of a Google sign-in (APP_RETURN_URL?token=…). */
export const APP_PAYMENT_RETURN_URL = `${APP_RETURN_URL}/billing`;

const KINDS: readonly string[] = ["checkout", "credits", "portal"] satisfies AppReturnKind[];
/** Stripe's Checkout session ids ("cs_test_…", "cs_live_…"): nothing else travels in an address. */
const SESSION_ID = /^cs_[A-Za-z0-9_]{1,250}$/;
/** Stripe writes the session's id in the success address in place of this. */
const SESSION_TEMPLATE = "{CHECKOUT_SESSION_ID}";

const isLocale = (value: string | null): value is Locale => (locales as readonly string[]).includes(value ?? "");

/**
 * The address Stripe sends the Android app's member to (success_url, cancel_url or the portal's return_url). `appUrl`
 * is the site's origin (NEXT_PUBLIC_APP_URL). A paid checkout carries its session id, as on the website.
 */
export function appReturnPageUrl(appUrl: string, locale: string, kind: AppReturnKind, status: AppReturnStatus | null = null): string {
  const params = new URLSearchParams({ kind, locale: isLocale(locale) ? locale : "fr" });
  const checkoutStatus = kind === "portal" ? null : (status ?? "cancel");
  if (checkoutStatus) params.set("status", checkoutStatus);
  // Stripe replaces the template only when it is written as is, never URL-encoded
  const session = checkoutStatus === "success" ? `&session_id=${SESSION_TEMPLATE}` : "";
  return `${appUrl.replace(/\/$/, "")}${APP_RETURN_PAGE}?${params}${session}`;
}

/** The return the page was opened for, from its address; null when it is not one SahaFit built. */
export function readAppReturn(params: { get(name: string): string | null }): AppReturn | null {
  const kind = params.get("kind");
  if (!kind || !KINDS.includes(kind)) return null;
  if (kind === "portal") return { kind, status: null, sessionId: null };
  const status = params.get("status");
  if (status !== "success" && status !== "cancel") return null;
  const sessionId = params.get("session_id");
  return { kind: kind as AppReturnKind, status, sessionId: status === "success" && sessionId && SESSION_ID.test(sessionId) ? sessionId : null };
}

/** The language of the return page, from its address (French by default, as the site). */
export const appReturnLocale = (params: { get(name: string): string | null }): Locale => {
  const locale = params.get("locale");
  return isLocale(locale) ? locale : "fr";
};

/** The deep link that opens the app from the return page; without a known return, the app is simply opened. */
export function appReturnDeepLink(appReturn: AppReturn | null): string {
  if (!appReturn) return APP_PAYMENT_RETURN_URL;
  const params = new URLSearchParams({ kind: appReturn.kind });
  if (appReturn.status) params.set("status", appReturn.status);
  if (appReturn.sessionId) params.set("session_id", appReturn.sessionId);
  return `${APP_PAYMENT_RETURN_URL}?${params}`;
}

/** The app was opened by the return page (and not by the end of a Google sign-in, nor another address). */
export function isAppPaymentReturn(url: string): boolean {
  if (!url.startsWith(APP_PAYMENT_RETURN_URL)) return false;
  const rest = url.slice(APP_PAYMENT_RETURN_URL.length);
  return rest === "" || rest.startsWith("?") || rest.startsWith("/");
}

/** What the return page told the app, read again with the same checks as on the server. */
export function parseAppPaymentReturn(url: string): AppReturn | null {
  if (!isAppPaymentReturn(url)) return null;
  const query = url.slice(APP_PAYMENT_RETURN_URL.length).replace(/^\/?\??/, "");
  return readAppReturn(new URLSearchParams(query));
}

/**
 * The page of the app that shows the outcome: the website's own return addresses, which confirm a paid checkout at once
 * (the webhook may come a few seconds later), or the cancelled checkout's notice. Null when the current page only needs
 * its data read again (the portal, a credits checkout left, a checkout without its session).
 */
export function appReturnPath(appReturn: AppReturn | null, locale: string): string | null {
  if (!appReturn || appReturn.kind === "portal") return null;
  const lang = isLocale(locale) ? locale : "fr";
  if (appReturn.kind === "checkout") {
    if (appReturn.status === "cancel") return `/${lang}/abonnement?checkout=cancel`;
    return appReturn.sessionId ? `/${lang}/abonnement?checkout=success&session_id=${appReturn.sessionId}` : null;
  }
  return appReturn.sessionId ? `/${lang}/profile?credits=success&session_id=${appReturn.sessionId}#credits` : null;
}

/**
 * The page the Android app opens when the payment deep link launched it: Android had closed the app while the tab was
 * open, so no page heard the link (App.getLaunchUrl). The outcome page when there is one, otherwise the page the
 * member paid from (their credits, or the subscriptions). Null for any other launch address.
 */
export function appLaunchReturnPath(url: string, locale: string): string | null {
  if (!isAppPaymentReturn(url)) return null;
  const appReturn = parseAppPaymentReturn(url);
  const lang = isLocale(locale) ? locale : "fr";
  return appReturnPath(appReturn, lang) ?? (appReturn?.kind === "credits" ? `/${lang}/profile#credits` : `/${lang}/abonnement`);
}
