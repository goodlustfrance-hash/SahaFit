import type { PremiumFeature } from "@/features/billing/ui/premium-lock";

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

/** The workouts a visitor can do without an account (workout-stepper.tsx, bag-rounds-trainer.tsx). */
export const GUEST_WORKOUT_LABELS = ["builder", "rounds"] as const;

/** The locks of the website (premium-lock.tsx): the compiler checks that every one is listed, and nothing else. */
const PREMIUM_FEATURES: Record<PremiumFeature, true> = {
  gps: true,
  heart_live: true,
  bag_levels: true,
  programs: true,
  fridge: true,
  coach: true,
};
export const PREMIUM_FEATURE_LABELS = Object.keys(PREMIUM_FEATURES) as PremiumFeature[];

/** The only labels a page may send with each event but a visit (a visit's source can be any link or site). */
const CLIENT_EVENT_LABELS: Record<Exclude<ClientUsageEvent, "visit">, readonly string[]> = {
  guest_start: GUEST_WORKOUT_LABELS,
  guest_finish: GUEST_WORKOUT_LABELS,
  paywall: PREMIUM_FEATURE_LABELS,
  // The lock the offers page was opened from (?from=), or none
  offers: [...PREMIUM_FEATURE_LABELS, DIRECT_LABEL],
};

/**
 * The label a count sent by a page is stored with (app/api/usage/route.ts). A visit keeps its source, normalised; every
 * other event keeps one of its own labels, anything else being "other": a script can then add no label of its own.
 */
export function clientUsageLabel(event: ClientUsageEvent, value: unknown): string {
  const label = normalizeUsageLabel(value);
  if (event === "visit") return label;
  return CLIENT_EVENT_LABELS[event].includes(label) ? label : OTHER_LABEL;
}

/**
 * The label an opening of the offers page is counted with: the lock it was opened from (?from=), else "direct". Null
 * when it is not a new view: a return from Stripe Checkout (?checkout=) or from the billing portal (?from=portal, its
 * return_url in billing.server.ts).
 */
export function offersViewLabel(query: { checkout?: string | string[]; from?: string | string[] }): string | null {
  if (query.checkout !== undefined || query.from === "portal") return null;
  return typeof query.from === "string" && query.from ? query.from : DIRECT_LABEL;
}

/** The day a count goes to: the UTC date, like the AI usage days. */
export function usageDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}
