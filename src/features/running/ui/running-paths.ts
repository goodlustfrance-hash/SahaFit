/**
 * Running routes. Links carry the locale prefix so that they stay inside the scope of the installed PWA
 * (the localized manifest has scope "/{locale}/"). usePathname() returns the visible URL, with or without prefix.
 */

const LOCALE_PREFIX = "(?:/[a-z]{2}(?:-[A-Z]{2})?)?";
const LIVE_PATH = new RegExp(`^${LOCALE_PREFIX}/running/?$`);
const RUNNING_PATH = new RegExp(`^${LOCALE_PREFIX}/running(?:/|$)`);

/** The /running page itself (setup, recovery card or live screen). */
export function isRunningLivePath(pathname: string | null | undefined): boolean {
  return typeof pathname === "string" && LIVE_PATH.test(pathname);
}

/** Any page of the running module (/running, /running/history, /running/[id]). */
export function isRunningPath(pathname: string | null | undefined): boolean {
  return typeof pathname === "string" && RUNNING_PATH.test(pathname);
}

export function runningHref(locale: string): string {
  return `/${locale}/running`;
}

export function runningHistoryHref(locale: string): string {
  return `/${locale}/running/history`;
}

/** Detail page of a run; `isNew` marks the page shown right after the finish. */
export function runDetailHref(locale: string, id: string, isNew = false): string {
  return `/${locale}/running/${encodeURIComponent(id)}${isNew ? "?new=1" : ""}`;
}
