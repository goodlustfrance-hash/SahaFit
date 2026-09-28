"use client";

import Link from "next/link";
import { ChevronRight, Footprints, Repeat, Route } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { SyncBadge } from "../summary/sync-badge";
import { formatCount } from "../summary/run-numbers";
import { formatRunDate, formatTimeOfDay } from "../summary/run-dates";
import { runDetailHref } from "../running-paths";
import { formatDistance, formatDuration, formatPace, NO_VALUE } from "../../model/format";

import type { RunMode, RunSummary, SyncState } from "../../model/types";

/** What a history row shows. Built by the containers from the history service items. */
export interface RunRowData {
  id: string;
  startedAt: number;
  mode: RunMode;
  title: string | null;
  distanceM: number;
  distanceSource: RunSummary["distanceSource"];
  activeMs: number;
  avgPaceSecPerKm: number | null;
  /** Step count of the run, null when it has none. */
  steps: number | null;
  syncState: SyncState;
  finished: boolean;
}

const MODE_ICONS = {
  free: Route,
  distance_goal: Route,
  duration_goal: Route,
  intervals: Repeat,
  treadmill: Footprints,
} as const;

/** One run of a list: date, title, distance, time, pace, steps and where it is saved. The whole row opens the run. */
export function RunRow({ run }: { run: RunRowData }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const Icon = MODE_ICONS[run.mode] ?? Route;
  const hasDistance = run.distanceSource !== "none";
  const pace = hasDistance ? formatPace(run.avgPaceSecPerKm) : NO_VALUE;

  return (
    <Link
      className="group flex min-h-16 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 !no-underline transition-colors hover:border-amber-400 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:border-amber-500/60"
      href={runDetailHref(locale, run.id)}
    >
      <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-gradient-to-br from-[#f59e0b] to-[#fbbf24] text-amber-950">
        <Icon aria-hidden className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-bold text-slate-900 dark:text-white">
            {run.title ?? t(`running_history.modes.${run.mode}`)}
          </span>
          {!run.finished ? (
            <span className="flex-none rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
              {t("running_history.history.unfinished")}
            </span>
          ) : null}
        </span>
        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
          {formatRunDate(run.startedAt, locale)} · <span dir="ltr">{formatTimeOfDay(run.startedAt, locale)}</span>
        </span>
        <span className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm tabular-nums">
          <span className="font-bold text-slate-900 dark:text-white" dir="ltr">
            {hasDistance ? formatDistance(run.distanceM, locale) : NO_VALUE}
          </span>
          <span className="text-slate-600 dark:text-slate-300" dir="ltr">
            {formatDuration(run.activeMs)}
          </span>
          {pace !== NO_VALUE ? (
            <span className="text-slate-600 dark:text-slate-300" dir="ltr">
              {pace}
              {t("running_history.per_km")}
            </span>
          ) : null}
          {run.steps !== null && run.steps > 0 ? (
            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
              <Footprints aria-hidden className="h-3.5 w-3.5 self-center text-amber-500" />
              <span dir="ltr">{formatCount(Math.round(run.steps), locale)}</span>
              <span className="sr-only">{t("running_history.totals.steps")}</span>
            </span>
          ) : null}
        </span>
      </span>
      <span className="flex flex-none flex-col items-end gap-2">
        <SyncBadge className="sm:hidden" compact state={run.syncState} />
        <SyncBadge className="hidden sm:inline-flex" state={run.syncState} />
        <ChevronRight aria-hidden className="h-5 w-5 text-slate-400 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
      </span>
    </Link>
  );
}
