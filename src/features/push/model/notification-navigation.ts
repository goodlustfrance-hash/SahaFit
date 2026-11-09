/**
 * A tapped notification moves a window that is already open through this page, not through the service worker:
 * Client.navigate() loads the page again, and a run recording in it would stop. public/sw.js focuses the window and
 * posts {type: NOTIFICATION_NAVIGATE_MESSAGE, path}; the page checks the message and goes there with its router
 * (ui/notification-navigation.tsx).
 */

import { locales } from "locales/types";

/** Same value as NOTIFICATION_NAVIGATE in public/sw.js (service-worker.test.ts checks it). */
export const NOTIFICATION_NAVIGATE_MESSAGE = "notification-navigate";

const MAX_PATH_LENGTH = 2_000;

/**
 * The path of this site a worker message asks for (pathname, query and hash), or null: another message, another site
 * ("//evil.com", "/\evil.com" resolve elsewhere), or not a path.
 */
export function notificationNavigatePath(data: unknown, origin: string): string | null {
  if (!data || typeof data !== "object") return null;
  const { type, path } = data as { type?: unknown; path?: unknown };
  if (type !== NOTIFICATION_NAVIGATE_MESSAGE || typeof path !== "string" || !path.startsWith("/") || path.length > MAX_PATH_LENGTH) return null;
  try {
    const url = new URL(path, origin);
    return url.origin === new URL(origin).origin ? url.pathname + url.search + url.hash : null;
  } catch {
    return null;
  }
}

export type NotificationNavigation = { kind: "navigate"; path: string } | { kind: "hold"; path: string } | { kind: "none" };

/**
 * What the page does with it: nothing when it is already there, else the router moves it, except while a run records
 * or is paused in this page: the runner stays on the run screen (a new page would leave the black screen and its
 * wake lock) and gets a link instead.
 */
export function notificationNavigation(path: string, page: { currentPath: string; runInProgress: boolean }): NotificationNavigation {
  if (withoutLocale(path) === withoutLocale(page.currentPath)) return { kind: "none" };
  return page.runInProgress ? { kind: "hold", path } : { kind: "navigate", path };
}

const LOCALE_PREFIX = new RegExp(`^/(?:${locales.join("|")})(?=[/?#]|$)`);

/**
 * A path without its language: a notification may point to "/coach/alerts" while the page shows "/fr/coach/alerts"
 * (proxy.ts moves an address without a language to the one with it), and that is the same page.
 */
function withoutLocale(path: string): string {
  const rest = path.replace(LOCALE_PREFIX, "");
  return rest.startsWith("/") ? rest : `/${rest}`;
}
