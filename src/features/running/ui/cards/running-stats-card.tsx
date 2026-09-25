"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ChevronRight, CloudOff, Footprints, RotateCw, TriangleAlert } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { formatCount } from "../summary/run-numbers";
import { runningHistoryHref, runningHref } from "../running-paths";
import { useRunList } from "../history/use-run-list";
import { periodBounds, inPeriod } from "../history/history-filter";
import { formatDistance, formatDuration, formatKcal, NO_VALUE } from "../../model/format";
import { totals } from "../../model/aggregate";

import type { ReactNode } from "react";
import type { RunTotals } from "../../model/aggregate";

function PeriodColumn({ title, sum }: { title: string; sum: RunTotals }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const kcal = sum.activeKcal === null ? NO_VALUE : formatKcal(sum.activeKcal, locale);
  const rows = [
    { label: t("running_history.card.time"), value: formatDuration(sum.activeMs) },
    { label: t("running_history.card.runs"), value: formatCount(sum.count, locale) },
    { label: t("running_history.card.kcal"), value: kcal, partial: sum.kcalPartial },
  ];
  return (
    <div className="min-w-0 rounded-2xl bg-slate-900/[0.03] p-3 dark:bg-white/[0.04]">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</p>
      <p className="mt-1 text-3xl font-black tabular-nums text-slate-900 dark:text-white">
        <span dir="ltr">{formatDistance(sum.distanceM, locale)}</span>
      </p>
      <dl className="mt-2 space-y-1 text-sm">
        {rows.map((row) => (
          <div className="flex items-baseline justify-between gap-2" key={row.label}>
            <dt className="truncate text-slate-500 dark:text-slate-400">{row.label}</dt>
            <dd className="flex-none font-semibold tabular-nums text-slate-900 dark:text-white">
              <span dir="ltr">{row.value}</span>
              {row.partial ? (
                <span className="ms-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                  {t("running_history.card.partial")}
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Notice({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="mt-3 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300" role="status">
      <span aria-hidden className="mt-0.5 flex-none">
        {icon}
      </span>
      {children}
    </p>
  );
}

/**
 * Running block of the statistics page: this week and this month, from the same totals as the history (the runs of the
 * account and of this device; a guest's runs of this device). When a part could not be read, it says so, as the history
 * does: the totals would otherwise look complete, or "no run yet" would show while runs exist.
 */
export function RunningStatsCard() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const { runs, loading, failed, server, localError, refetch } = useRunList();

  const { week, month, any } = useMemo(() => {
    const now = new Date();
    const finished = runs.filter((run) => run.finished);
    const weekBounds = periodBounds("week", now);
    const monthBounds = periodBounds("month", now);
    return {
      week: totals(finished.filter((run) => inPeriod(run.startedAt, weekBounds)).map((run) => run.listItem)),
      month: totals(finished.filter((run) => inPeriod(run.startedAt, monthBounds)).map((run) => run.listItem)),
      any: finished.length > 0,
    };
  }, [runs]);

  // Only the runs of this device are counted: said under the totals
  const serverNotice =
    server === "offline"
      ? t("running_history.history.offline")
      : server === "error"
        ? t("running_history.history.server_error")
        : server === "unauthorized"
          ? t("running_history.history.unauthorized")
          : server === "account_mismatch"
            ? t("running_history.history.account_mismatch")
            : null;

  return (
    <section
      aria-labelledby="running-stats-title"
      className="mb-8 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/60"
    >
      <div className="flex items-center gap-3 bg-gradient-to-br from-[#78350f] via-[#b45309] to-[#d97706] rtl:bg-gradient-to-bl px-4 py-3 text-white">
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-white/20">
          <Footprints aria-hidden className="h-5 w-5" />
        </span>
        <h2 className="text-lg font-black" id="running-stats-title">
          {t("running_history.card.title")}
        </h2>
      </div>
      <div className="p-4">
        {/* The runs of the account are still on their way: no "no run yet" before they arrive */}
        {(loading || server === "pending") && !any ? (
          <div className="h-32 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700/60" />
        ) : failed ? (
          <div className="text-center">
            <p className="text-sm text-slate-600 dark:text-slate-300">{t("running_history.history.load_error")}</p>
            <button
              className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-full border border-amber-500 px-5 font-semibold text-amber-800 dark:text-amber-300"
              onClick={refetch}
              type="button"
            >
              <RotateCw aria-hidden className="h-4 w-4" />
              {t("running_history.history.retry")}
            </button>
          </div>
        ) : !any ? (
          <div className="text-center">
            <p className="text-sm text-slate-600 dark:text-slate-300">{t("running_history.card.empty")}</p>
            <Link
              className="mt-3 inline-flex min-h-12 items-center justify-center rounded-full bg-amber-500 px-5 font-semibold text-amber-950 !no-underline hover:bg-amber-400"
              href={runningHref(locale)}
            >
              {t("running_history.card.start")}
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
            <PeriodColumn sum={week} title={t("running_history.card.this_week")} />
            <PeriodColumn sum={month} title={t("running_history.card.this_month")} />
          </div>
        )}
        {!failed && serverNotice ? (
          <Notice icon={server === "offline" ? <CloudOff className="h-4 w-4" /> : <TriangleAlert className="h-4 w-4" />}>{serverNotice}</Notice>
        ) : null}
        {localError ? <Notice icon={<TriangleAlert className="h-4 w-4" />}>{t("running_history.history.local_error")}</Notice> : null}
        {any ? (
          <Link
            className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-xl border border-amber-500/50 px-4 font-semibold text-amber-700 !no-underline transition-colors hover:bg-amber-500/10 dark:text-amber-300"
            href={runningHistoryHref(locale)}
          >
            {t("running_history.card.see_history")}
            <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
          </Link>
        ) : null}
      </div>
    </section>
  );
}
