"use client";

import { appLaunchReturnPath, parseAppPaymentReturn } from "../model/app-return";

import { isReturnClaimed } from "@/shared/lib/native/external-page";

/**
 * A payment's deep link that no page of the Android app waits for: Android closed the app while the Stripe tab was open,
 * so the page that opened Stripe (use-stripe-page.ts) is gone. Capacitor can hand the same link over several times:
 * - when it starts the app in a new task (a true cold start), both as the launch address (App.getLaunchUrl()) and as an
 *   appUrlOpen event: BridgeActivity sends its starting intent again as a new one, and Capacitor keeps that event until
 *   the first listener;
 * - when Android had only ended the app's process (its task stays), as such a kept appUrlOpen event alone;
 * - each time the page is loaded again (a reload, the end of a sign-in): the launch address stays the same while the
 *   app runs;
 * - each time Android recreates the activity: it starts again with the same intent, so both ways come back.
 * One guard serves both ways: a link's page is opened once. A handled link is remembered by its payment (the Checkout
 * session, or the whole link without one) on this page, in the session storage for the WebView's life, and in the local
 * storage for HANDLED_FOR_MS (a recreated activity has a new WebView, whose session storage is empty).
 */

const HANDLED_KEY = "sahafit:payment-return";
/** Long enough for an activity recreated meanwhile; short, so an identical link of a later visit (the portal) opens again. */
const HANDLED_FOR_MS = 30 * 60 * 1000;

type StorageName = "localStorage" | "sessionStorage";
/** The payments handled, with the time (ms). */
type Marks = Record<string, number>;

/** On this page as well: with the storage blocked (private mode), the link is still opened once per page. */
const handled = new Set<string>();

/** The payment a link is about: its Checkout session whatever the address, or the link itself (portal, cancel). */
const paymentKey = (url: string) => parseAppPaymentReturn(url)?.sessionId ?? url;

/** The marks kept in a storage; the local storage's older than HANDLED_FOR_MS are forgotten. */
function readMarks(name: StorageName, now: number): Marks {
  try {
    const stored: unknown = JSON.parse(globalThis[name].getItem(HANDLED_KEY) ?? "{}");
    if (!stored || typeof stored !== "object") return {};
    const recent = (time: unknown) => typeof time === "number" && (name === "sessionStorage" || Math.abs(now - time) < HANDLED_FOR_MS);
    return Object.fromEntries(Object.entries(stored).filter(([, time]) => recent(time)));
  } catch {
    return {};
  }
}

function writeMark(name: StorageName, key: string, now: number) {
  try {
    globalThis[name].setItem(HANDLED_KEY, JSON.stringify({ ...readMarks(name, now), [key]: now }));
  } catch {
    // The page's own memory still keeps it
  }
}

/** True the first time a payment's link is heard, by either way; false once it was handled. */
function takeOnce(url: string): boolean {
  const key = paymentKey(url);
  const now = Date.now();
  const marked = (name: StorageName) => Object.hasOwn(readMarks(name, now), key);
  if (handled.has(key) || marked("sessionStorage") || marked("localStorage")) return false;
  handled.add(key);
  writeMark("sessionStorage", key, now);
  writeMark("localStorage", key, now);
  return true;
}

/** The page to open for the app's launch address, the first time only; null for any other address. */
export function takeLaunchReturnPath(url: string, locale: string): string | null {
  const path = appLaunchReturnPath(url, locale);
  return path && takeOnce(url) ? path : null;
}

/**
 * The page to open for a deep link heard by the app, the first time only, and when it is no visit's from here (that page
 * then handles it). Null for the launch address already opened by takeLaunchReturnPath.
 */
export function unclaimedReturnPath(url: string, locale: string): string | null {
  if (isReturnClaimed(url)) return null;
  const path = appLaunchReturnPath(url, locale);
  return path && takeOnce(url) ? path : null;
}
