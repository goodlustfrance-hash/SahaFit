/**
 * Running routes. Links carry the locale prefix so that they stay inside the scope of the installed PWA
 * (the localized manifest has scope "/{locale}/"). usePathname() returns the visible URL, with or without prefix.
 *
 * The summary of a run opens on the /running page itself (/running?run=<id>): that page is cached by the service
 * worker whatever the id, and the summary is read from the device, so it also opens offline right after the finish.
 * /running/<id> stays as an alias for old links.
 */

const LOCALE_PREFIX = "(?:/[a-z]{2}(?:-[A-Z]{2})?)?";
const LIVE_PATH = new RegExp(`^${LOCALE_PREFIX}/running/?$`);
const RUNNING_PATH = new RegExp(`^${LOCALE_PREFIX}/running(?:/|$)`);

/** Query parameters of a run summary shown on /running. */
export const RUN_SUMMARY_PARAM = "run";
export const RUN_SUMMARY_NEW_PARAM = "new";
/** Ids are client UUIDs; anything longer is not a run id. */
const MAX_RUN_ID_LENGTH = 128;

/** The /running page itself (setup, recovery card, live screen or a run summary). */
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

/** Summary of a run, on the /running page; `isNew` marks the summary shown right after the finish. */
export function runDetailHref(locale: string, id: string, isNew = false): string {
  const query = `${RUN_SUMMARY_PARAM}=${encodeURIComponent(id)}${isNew ? `&${RUN_SUMMARY_NEW_PARAM}=1` : ""}`;
  return `${runningHref(locale)}?${query}`;
}

interface SearchParamsLike {
  get(name: string): string | null;
}

/** The run summary requested by the query of /running, if any. */
export function runSummaryFromSearch(search: SearchParamsLike | null | undefined): { id: string; isNew: boolean } | null {
  const id = search?.get(RUN_SUMMARY_PARAM)?.trim();
  if (!id || id.length > MAX_RUN_ID_LENGTH) return null;
  return { id, isNew: search?.get(RUN_SUMMARY_NEW_PARAM) === "1" };
}

/**
 * The live screen is the one showing: /running without a run summary. The mini bar hides only there, so that a run in
 * progress stays reachable while a summary is open on /running.
 */
export function isRunningLiveView(pathname: string | null | undefined, search: SearchParamsLike | null | undefined): boolean {
  return isRunningLivePath(pathname) && runSummaryFromSearch(search) === null;
}

/**
 * Changes the URL of the /running page without a request to the server (the page is already rendered and reads the
 * query), so that the summary opens offline too. Only valid while the /running page is displayed.
 */
export function showOnRunningPage(href: string, mode: "push" | "replace", history: Pick<History, "pushState" | "replaceState"> = window.history): void {
  if (mode === "replace") history.replaceState(null, "", href);
  else history.pushState(null, "", href);
}
