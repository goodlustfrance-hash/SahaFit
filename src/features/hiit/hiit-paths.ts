/**
 * HIIT routes. Links carry the locale prefix so that they stay inside the scope of the installed PWA (the localized
 * manifest has scope "/{locale}/"). usePathname() returns the visible URL, with or without the prefix.
 *
 * The summary of a session opens on the /hiit page itself (/hiit?session=<id>): that page is cached by the service
 * worker whatever the id, and the summary is read from the device (HIIT history in localStorage), so it also opens
 * offline right after the finish. "?repeat=<id>" opens the setup with the settings of that past session.
 */

const LOCALE_PREFIX = "(?:/[a-z]{2}(?:-[A-Z]{2})?)?";
const HIIT_PAGE_PATH = new RegExp(`^${LOCALE_PREFIX}/hiit/?$`);
const HIIT_PATH = new RegExp(`^${LOCALE_PREFIX}/hiit(?:/|$)`);

/** Query parameters of the /hiit page. */
export const HIIT_SESSION_PARAM = "session";
export const HIIT_SESSION_NEW_PARAM = "new";
export const HIIT_REPEAT_PARAM = "repeat";
/** Session ids are "hiit-" + a UUID; anything longer is not a session id. */
const MAX_SESSION_ID_LENGTH = 100;
const SESSION_ID = /^hiit-[A-Za-z0-9-]{1,95}$/;

interface SearchParamsLike {
  get(name: string): string | null;
}

/** Any page of the HIIT module. */
export function isHiitPath(pathname: string | null | undefined): boolean {
  return typeof pathname === "string" && HIIT_PATH.test(pathname);
}

/** The /hiit page itself (setup, recovery card, live screen or a session summary). */
export function isHiitPagePath(pathname: string | null | undefined): boolean {
  return typeof pathname === "string" && HIIT_PAGE_PATH.test(pathname);
}

export function hiitHref(locale: string): string {
  return `/${locale}/hiit`;
}

/** Follow-along weight-loss video sessions of the module (a page of its own, not the timer). */
export function hiitVideosHref(locale: string): string {
  return `${hiitHref(locale)}/videos`;
}

/** Summary of a session, on the /hiit page; `isNew` marks the summary shown right after the finish. */
export function hiitSessionHref(locale: string, id: string, isNew = false): string {
  const query = `${HIIT_SESSION_PARAM}=${encodeURIComponent(id)}${isNew ? `&${HIIT_SESSION_NEW_PARAM}=1` : ""}`;
  return `${hiitHref(locale)}?${query}`;
}

/** Setup of the /hiit page, prefilled with the settings of a past session ("Repeat" of the workout history). */
export function hiitRepeatHref(locale: string, id: string): string {
  return `${hiitHref(locale)}?${HIIT_REPEAT_PARAM}=${encodeURIComponent(id)}`;
}

function sessionIdParam(search: SearchParamsLike | null | undefined, name: string): string | null {
  const id = search?.get(name)?.trim();
  if (!id || id.length > MAX_SESSION_ID_LENGTH || !SESSION_ID.test(id)) return null;
  return id;
}

/** The session summary requested by the query of /hiit, if any. */
export function hiitSessionFromSearch(search: SearchParamsLike | null | undefined): { id: string; isNew: boolean } | null {
  const id = sessionIdParam(search, HIIT_SESSION_PARAM);
  return id ? { id, isNew: search?.get(HIIT_SESSION_NEW_PARAM) === "1" } : null;
}

/** The past session whose settings the setup should load (?repeat=<id>), if any. */
export function hiitRepeatFromSearch(search: SearchParamsLike | null | undefined): string | null {
  return sessionIdParam(search, HIIT_REPEAT_PARAM);
}

/**
 * The live screen (or the setup) is the one showing: /hiit without a session summary. A mini bar hides only there, so
 * that a session in progress stays reachable while a summary is open on /hiit.
 */
export function isHiitLiveView(pathname: string | null | undefined, search: SearchParamsLike | null | undefined): boolean {
  return isHiitPagePath(pathname) && hiitSessionFromSearch(search) === null;
}

/**
 * Changes the URL of the /hiit page without a request to the server (the page is already rendered and reads the query),
 * so that the summary opens offline too. Only valid while the /hiit page is displayed.
 */
export function showOnHiitPage(href: string, mode: "push" | "replace", history: Pick<History, "pushState" | "replaceState"> = window.history): void {
  if (mode === "replace") history.replaceState(null, "", href);
  else history.pushState(null, "", href);
}
