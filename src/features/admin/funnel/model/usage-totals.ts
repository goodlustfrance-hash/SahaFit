import type { UsageEvent } from "@/features/usage/model/usage-events";

/**
 * The anonymous counters of a period as the funnel page shows them (prisma UsageCounter, summed over the days). Pure, so
 * the page and the tests share the order and the totals.
 */

export interface UsageRow {
  event: string;
  label: string;
  count: number;
}

export interface UsageLabelCount {
  label: string;
  count: number;
}

/** The totals of one event by label, the largest first (then by label, for a stable order). */
export function usageByLabel(rows: readonly UsageRow[], event: UsageEvent): UsageLabelCount[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (row.event === event) totals.set(row.label, (totals.get(row.label) ?? 0) + row.count);
  }
  return [...totals]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function usageTotal(rows: readonly UsageRow[], event: UsageEvent): number {
  return rows.reduce((sum, row) => (row.event === event ? sum + row.count : sum), 0);
}

/** The row that sums the labels not shown one by one: never a stored label ("*" is not allowed in one, usage-events.ts). */
export const OTHERS_ROW = "*";

/** Sources shown one by one at most, the others summed in the OTHERS_ROW (a visit's source can be any link or site). */
export const MAX_SOURCE_LABELS = 15;
/** A source counted fewer times is summed in the OTHERS_ROW: a single sign-up cannot be tied to the source it came from. */
export const MIN_SOURCE_COUNT = 3;

/**
 * What the iPhone app never shows, even to an administrator (App Store rule 3.1.1): a source naming Android, the APK,
 * Stripe or Google Play (a referrer such as com.google.android.gm, a ?ref=stripe).
 */
const HIDDEN_IN_IOS_APP = /android|apk|stripe|play\.google/i;

export function isHiddenInIosApp(label: string): boolean {
  return HIDDEN_IN_IOS_APP.test(label);
}

export interface LabelFolding {
  /** Labels shown one by one at most, the largest first */
  max?: number;
  /** A label counted fewer times is not shown one by one */
  min?: number;
  /** A label never shown one by one */
  hide?: (label: string) => boolean;
}

/**
 * The rows of a counter as shown (rows sorted the largest first, as usageByLabel gives them): the labels kept one by
 * one, then a single OTHERS_ROW with the sum of every other label (none when nothing is left out).
 */
export function foldLabels(rows: readonly UsageLabelCount[], { max = Infinity, min = 0, hide }: LabelFolding = {}): UsageLabelCount[] {
  const shown: UsageLabelCount[] = [];
  let others = 0;
  for (const row of rows) {
    if (shown.length < max && row.count >= min && !hide?.(row.label)) shown.push(row);
    else others += row.count;
  }
  return others > 0 ? [...shown, { label: OTHERS_ROW, count: others }] : shown;
}

export interface GuestWorkoutRow {
  label: string;
  started: number;
  finished: number;
}

/**
 * Started and finished workouts without an account, by kind ("builder", "rounds"), in the order of the most started,
 * then the kinds only finished in the period (started the day before it). A hidden label goes to a last OTHERS_ROW.
 */
export function guestWorkouts(rows: readonly UsageRow[], hide?: (label: string) => boolean): GuestWorkoutRow[] {
  const table = new Map<string, GuestWorkoutRow>();
  const add = (label: string, column: "started" | "finished", count: number) => {
    const key = hide?.(label) ? OTHERS_ROW : label;
    const row = table.get(key) ?? { label: key, started: 0, finished: 0 };
    row[column] += count;
    table.set(key, row);
  };
  for (const { label, count } of usageByLabel(rows, "guest_start")) add(label, "started", count);
  for (const { label, count } of usageByLabel(rows, "guest_finish")) add(label, "finished", count);
  const others = table.get(OTHERS_ROW);
  table.delete(OTHERS_ROW);
  return others ? [...table.values(), others] : [...table.values()];
}
