/**
 * The anonymous counters of the website (prisma UsageCounter, docs/parcours-membres.md): a total per day, event and
 * label, and nothing else (no identifier, no cookie, no link to an account). Pure rules shared by the pages that count,
 * the endpoint that receives their counts (app/api/usage/route.ts) and the admin funnel that reads them.
 */

/** Events a page of the website may send to POST /api/usage. */
export const CLIENT_USAGE_EVENTS = ["visit", "guest_start", "guest_finish", "paywall", "offers"] as const;
export type ClientUsageEvent = (typeof CLIENT_USAGE_EVENTS)[number];

/** Events the server counts itself when an account is created: never accepted from the endpoint, anybody could send them. */
export const SERVER_USAGE_EVENTS = ["signup", "signup_source"] as const;
export type ServerUsageEvent = (typeof SERVER_USAGE_EVENTS)[number];

export type UsageEvent = ClientUsageEvent | ServerUsageEvent;

export function isClientUsageEvent(value: unknown): value is ClientUsageEvent {
  return typeof value === "string" && (CLIENT_USAGE_EVENTS as readonly string[]).includes(value);
}

/** The label of a value that cannot be kept as it is (unknown characters, too long). */
export const OTHER_LABEL = "other";
/** The visit or sign-up label without a source: no ref, no utm_source, no other site before. */
export const DIRECT_LABEL = "direct";

const LABEL = /^[a-z0-9_.-]{1,40}$/;

/**
 * A label as it is stored: lower case letters, digits, "_", "." and "-", 40 characters at most. Nothing (an empty or
 * missing value) stays "" (nothing applies); any other value becomes "other", so a free text can never be kept.
 */
export function normalizeUsageLabel(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return OTHER_LABEL;
  const label = value.trim().toLowerCase();
  if (!label) return "";
  return LABEL.test(label) ? label : OTHER_LABEL;
}

/** The day a count goes to: the UTC date, like the AI usage days. */
export function usageDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}
