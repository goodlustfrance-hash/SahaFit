import type { ClientUsageEvent } from "../model/usage-events";

import { isNativeApp } from "@/shared/lib/native/native-app";

/** The endpoint that adds the count to the day's total (app/api/usage/route.ts). */
export const USAGE_ENDPOINT = "/api/usage";

/**
 * Counts one event of the website for the admin's anonymous totals (docs/parcours-membres.md), without waiting for the
 * answer and without ever failing the page. Nothing is kept on the device and nothing names the visitor: only the event
 * and its label leave. Inside the store apps nothing is sent at all (their privacy labels declare no usage statistics);
 * the server also ignores their user agent.
 */
export function countUsage(event: ClientUsageEvent, label = ""): void {
  if (typeof window === "undefined" || isNativeApp()) return;
  const body = JSON.stringify({ event, label });
  try {
    // A beacon still leaves when the page is being left (a sign-up link, a finished workout that navigates)
    if (navigator.sendBeacon?.(USAGE_ENDPOINT, new Blob([body], { type: "application/json" }))) return;
  } catch {
    // Some browsers refuse a JSON beacon: the request below does the same
  }
  fetch(USAGE_ENDPOINT, {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json" },
    // The count is not linked to an account: the session cookie has no reason to go with it
    credentials: "omit",
    keepalive: true,
  }).catch(() => undefined);
}
