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

/** Started and finished workouts without an account, by kind ("builder", "rounds"), in the order of the most started. */
export function guestWorkouts(rows: readonly UsageRow[]): Array<{ label: string; started: number; finished: number }> {
  const finished = new Map(usageByLabel(rows, "guest_finish").map(({ label, count }) => [label, count]));
  const started = usageByLabel(rows, "guest_start");
  // The most started first, then the kinds only finished in the period (started the day before it)
  const onlyFinished = [...finished.keys()].filter((label) => !started.some((row) => row.label === label));
  const labels = [...started.map(({ label }) => label), ...onlyFinished];
  return labels.map((label) => ({
    label,
    started: started.find((row) => row.label === label)?.count ?? 0,
    finished: finished.get(label) ?? 0,
  }));
}
