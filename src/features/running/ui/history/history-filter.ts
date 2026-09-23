/**
 * History filters: calendar periods in local time (weeks start on Monday, as in the statistics overview) and run
 * types. "Outdoor" means every run tracked by GPS (intervals included); "intervals" narrows to interval sessions.
 */
import { startOfMonth, startOfWeek } from "../../model/aggregate";

import type { RunMode } from "../../model/types";

export const HISTORY_PERIODS = ["week", "month", "year", "all"] as const;
export type HistoryPeriod = (typeof HISTORY_PERIODS)[number];

export const HISTORY_TYPES = ["all", "outdoor", "treadmill", "intervals"] as const;
export type HistoryType = (typeof HISTORY_TYPES)[number];

export interface PeriodBounds {
  /** Inclusive, ms since the epoch. */
  from: number;
  /** Exclusive. */
  to: number;
}

/** Current calendar period containing `now`; null for "all". */
export function periodBounds(period: HistoryPeriod, now: Date): PeriodBounds | null {
  if (period === "all" || Number.isNaN(now.getTime())) return null;
  if (period === "week") {
    const start = startOfWeek(now);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return { from: start.getTime(), to: end.getTime() };
  }
  if (period === "month") {
    const start = startOfMonth(now);
    return { from: start.getTime(), to: new Date(start.getFullYear(), start.getMonth() + 1, 1).getTime() };
  }
  return { from: new Date(now.getFullYear(), 0, 1).getTime(), to: new Date(now.getFullYear() + 1, 0, 1).getTime() };
}

export function matchesType(mode: RunMode, type: HistoryType): boolean {
  switch (type) {
    case "all":
      return true;
    case "outdoor":
      return mode !== "treadmill";
    case "treadmill":
      return mode === "treadmill";
    case "intervals":
      return mode === "intervals";
  }
}

export function inPeriod(startedAt: number, bounds: PeriodBounds | null): boolean {
  if (!bounds) return true;
  return Number.isFinite(startedAt) && startedAt >= bounds.from && startedAt < bounds.to;
}

export function filterRuns<T extends { startedAt: number; mode: RunMode }>(
  runs: readonly T[],
  period: HistoryPeriod,
  type: HistoryType,
  now: Date,
): T[] {
  const bounds = periodBounds(period, now);
  return runs.filter((run) => matchesType(run.mode, type) && inPeriod(run.startedAt, bounds));
}
