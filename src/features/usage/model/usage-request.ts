import { z } from "zod";

import { CLIENT_USAGE_EVENTS } from "./usage-events";

/**
 * Which requests to POST /api/usage are counted. Only the pages of the website in a browser: the store apps never count
 * (their privacy labels declare no usage statistics), nor do robots, nor another site posting to the endpoint.
 */

/**
 * Body sent by countUsage(). The label is checked when stored (clientUsageLabel, usage-events.ts): a value that cannot
 * be one, or that is not one of the event's own labels, is counted as "other"; the endpoint's body limit bounds its size.
 */
export const usageCountSchema = z.object({
  event: z.enum(CLIENT_USAGE_EVENTS),
  label: z.unknown().optional(),
});

/** The store apps add "SahaFitApp/android" or "SahaFitApp/ios" to their user agent (capacitor.config.ts). */
const STORE_APP = /SahaFitApp\//;

/** Crawlers, link previews, monitors, headless browsers and HTTP libraries (a browser always names itself otherwise). */
const ROBOT = new RegExp(
  [
    "bot\\b|bot/|crawl|spider|slurp|preview|facebookexternalhit|embedly",
    "headless|lighthouse|pagespeed|phantomjs|selenium|puppeteer|playwright",
    "curl/|wget/|python|httpclient|okhttp|go-http-client|java/|node-fetch|axios|undici|postman|insomnia",
  ].join("|"),
  "i",
);

/** A person's browser on the website: not the store apps, not a robot, not an empty user agent. */
export function isCountedUserAgent(userAgent: string | null | undefined): boolean {
  const agent = userAgent?.trim() ?? "";
  return agent.length > 0 && !STORE_APP.test(agent) && !ROBOT.test(agent);
}

/**
 * Sent by a page of SahaFit itself: the browser says so (Sec-Fetch-Site: same-origin), or the request comes from one of
 * the trusted origins (better-auth's list: saha-fit.com, its www, the app's own address). A page of another site, or a
 * request without either header, is not counted.
 */
export function isSameOriginRequest(headers: Headers, trustedOrigins: readonly string[]): boolean {
  if (headers.get("sec-fetch-site") === "same-origin") return true;
  const origin = headers.get("origin");
  if (!origin) return false;
  try {
    return trustedOrigins.includes(new URL(origin).origin);
  } catch {
    return false;
  }
}
