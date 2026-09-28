import type { CalorieEstimate, RunMode, RunSummary } from "./types";

/**
 * Totals over several runs (history, statistics).
 *
 * The average pace of several runs is total time / total distance, where each run contributes the time that produced
 * its distance (observedMs for a GPS distance, activeMs for a manual or step based distance), never the mean of the
 * paces. Calories and steps are summed over the runs that have them; the total says when some are missing.
 */

export interface RunListItem {
  id: string;
  startedAt: number;
  mode: RunMode;
  distanceM: number;
  distanceSource: RunSummary["distanceSource"];
  activeMs: number;
  observedMs: number;
  activeKcal: number | null;
  calorieStatus: CalorieEstimate["status"];
  steps: number | null;
}

export interface RunTotals {
  count: number;
  distanceM: number;
  activeMs: number;
  /** Sum of the available estimates; null when runs exist and none has one; 0 for no run at all. */
  activeKcal: number | null;
  /** The sum above leaves out runs without an estimate, or includes partial estimates. */
  kcalPartial: boolean;
  /** Sum of the step counts; null when runs exist and none has one; 0 for no run at all. */
  steps: number | null;
  /** The sum above leaves out runs without a step count. */
  stepsPartial: boolean;
  avgPaceSecPerKm: number | null;
}

export interface PeriodTotals extends RunTotals {
  /** First instant of the period (local time): Monday 00:00 for a week, the 1st at 00:00 for a month. */
  start: Date;
  /** First instant of the next period (exclusive). */
  end: Date;
}

export type AggregatePeriod = "week" | "month";

/** Below this distance an average pace is meaningless (same rule as the laps). */
const MIN_PACE_DISTANCE_M = 1;

const nonNegative = (value: number | null | undefined) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

/** The time that produced the distance of a run, or 0 when the run has no distance to pace. */
function paceTimeMs(item: RunListItem): number {
  if (item.distanceSource === "gps") return nonNegative(item.observedMs);
  if (item.distanceSource === "manual" || item.distanceSource === "steps_estimate") return nonNegative(item.activeMs);
  return 0;
}

/** List item from a stored run. */
export function toRunListItem(run: { id: string; mode: RunMode; startedAt: number; summary: RunSummary }): RunListItem {
  const { summary } = run;
  return {
    id: run.id,
    startedAt: summary.startedAt ?? run.startedAt,
    mode: run.mode,
    distanceM: summary.distanceM,
    distanceSource: summary.distanceSource,
    activeMs: summary.activeMs,
    observedMs: summary.observedMs,
    activeKcal: summary.calories.activeKcal,
    calorieStatus: summary.calories.status,
    steps: summary.steps.count,
  };
}

export function totals(items: readonly RunListItem[]): RunTotals {
  let distanceM = 0;
  let activeMs = 0;
  let kcal = 0;
  let kcalCount = 0;
  let kcalIncomplete = false;
  let steps = 0;
  let stepsCount = 0;
  let paceMs = 0;
  let paceDistanceM = 0;

  for (const item of items) {
    const distance = nonNegative(item.distanceM);
    distanceM += distance;
    activeMs += nonNegative(item.activeMs);

    const itemKcal = item.activeKcal;
    if (item.calorieStatus !== "unavailable" && typeof itemKcal === "number" && Number.isFinite(itemKcal) && itemKcal >= 0) {
      kcal += itemKcal;
      kcalCount++;
      if (item.calorieStatus === "partial") kcalIncomplete = true;
    } else {
      kcalIncomplete = true;
    }

    if (typeof item.steps === "number" && Number.isFinite(item.steps) && item.steps >= 0) {
      steps += item.steps;
      stepsCount++;
    }

    const time = paceTimeMs(item);
    // A run enters the pace only with both its distance and the time that produced it
    if (distance > 0 && time > 0) {
      paceMs += time;
      paceDistanceM += distance;
    }
  }

  // No run: nothing is missing, the sum is 0. Runs without any estimate: unknown, not 0.
  let activeKcal: number | null = kcal;
  if (items.length > 0 && kcalCount === 0) activeKcal = null;
  return {
    count: items.length,
    distanceM,
    activeMs,
    activeKcal,
    kcalPartial: activeKcal !== null && kcalIncomplete,
    steps: items.length > 0 && stepsCount === 0 ? null : steps,
    stepsPartial: stepsCount > 0 && stepsCount < items.length,
    avgPaceSecPerKm: paceDistanceM >= MIN_PACE_DISTANCE_M ? paceMs / 1000 / (paceDistanceM / 1000) : null,
  };
}

/** Monday 00:00 local time of the week of `date` (same convention as the statistics overview). */
export function startOfWeek(date: Date): Date {
  const monday = new Date(date);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

/** 1st of the month 00:00 local time. */
export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/** Start of the period `offset` periods after the one starting at `start` (calendar arithmetic, DST safe). */
function shiftPeriod(start: Date, period: AggregatePeriod, offset: number): Date {
  if (period === "month") return new Date(start.getFullYear(), start.getMonth() + offset, 1);
  const shifted = new Date(start);
  shifted.setDate(shifted.getDate() + 7 * offset);
  return shifted;
}

/**
 * `count` consecutive periods ending with the one that contains `now`, oldest first. A run belongs to the period of
 * its start (local time). Periods without runs are present with zero totals.
 */
export function groupByPeriod(items: readonly RunListItem[], period: AggregatePeriod, now: Date, count: number): PeriodTotals[] {
  if (!Number.isFinite(count) || count < 1 || Number.isNaN(now.getTime())) return [];
  const periods = Math.floor(count);
  const startOf = period === "week" ? startOfWeek : startOfMonth;
  const current = startOf(now);

  const starts = Array.from({ length: periods }, (_, i) => shiftPeriod(current, period, i - (periods - 1)));
  const index = new Map(starts.map((start, i) => [start.getTime(), i]));
  const buckets: RunListItem[][] = starts.map(() => []);

  for (const item of items) {
    if (!Number.isFinite(item.startedAt)) continue;
    const bucket = index.get(startOf(new Date(item.startedAt)).getTime());
    if (bucket !== undefined) buckets[bucket].push(item);
  }

  return starts.map((start, i) => ({ start, end: shiftPeriod(start, period, 1), ...totals(buckets[i]) }));
}
