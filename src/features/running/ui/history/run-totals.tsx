"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useMemo, useState } from "react";
import { Clock, Flame, Footprints, Gauge, ListChecks, Route } from "lucide-react";
import { rtlLocales } from "locales/types";
import { useCurrentLocale, useI18n } from "locales/client";

import { formatCount, formatDecimal } from "../summary/run-numbers";
import { formatMonth, formatShortDate } from "../summary/run-dates";
import { chipClass, sectionClass } from "../styles";
import { formatDistance, formatDuration, formatKcal, formatPace, NO_VALUE } from "../../model/format";
import { groupByPeriod, totals } from "../../model/aggregate";

import type { LucideIcon } from "lucide-react";
import type { AggregatePeriod, RunListItem } from "../../model/aggregate";

import { useChartTheme } from "@/features/statistics/hooks/use-chart-theme";

/** Bars shown in the chart: the current period and the 11 before it (empty periods included). */
const CHART_PERIODS = 12;

function Kpi({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: string; hint?: string | null }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800/60">
      <Icon aria-hidden className="mb-1.5 h-4 w-4 text-amber-500" />
      <p className="text-xl font-black tabular-nums text-slate-900 dark:text-white">
        <span dir="ltr">{value}</span>
      </p>
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
      {hint ? <p className="mt-0.5 text-[11px] leading-snug text-amber-700 dark:text-amber-300">{hint}</p> : null}
    </div>
  );
}

interface RunTotalsProps {
  /** Runs of the selected period and type (totals). */
  items: readonly RunListItem[];
  /** Runs of the selected type, any date (chart). */
  chartItems: readonly RunListItem[];
  now: Date;
}

/**
 * Totals of the selection and distance per week or month. The average pace is the time during which the distances were
 * measured (GPS observed time, active time for a typed distance) / total distance (aggregate.ts), never an average of
 * paces; its hint says so, since that time is not the active time shown next to it.
 */
export function RunTotals({ items, chartItems, now }: RunTotalsProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const { colors } = useChartTheme();
  const [period, setPeriod] = useState<AggregatePeriod>("week");
  const rtl = rtlLocales.includes(locale);

  const sum = useMemo(() => totals(items), [items]);
  const buckets = useMemo(() => groupByPeriod(chartItems, period, now, CHART_PERIODS), [chartItems, period, now]);
  const chartData = buckets.map((bucket) => ({
    key: bucket.start.getTime(),
    label: period === "week" ? formatShortDate(bucket.start.getTime(), locale) : formatMonth(bucket.start.getTime(), locale),
    km: bucket.distanceM / 1000,
    distanceM: bucket.distanceM,
    count: bucket.count,
  }));

  const kcalValue = sum.activeKcal === null ? NO_VALUE : formatKcal(sum.activeKcal, locale);

  return (
    <section aria-labelledby="run-totals-title" className="space-y-3">
      <h2 className="text-lg font-bold text-slate-900 dark:text-white" id="run-totals-title">
        {t("running_history.totals.title")}
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Kpi icon={Route} label={t("running_history.totals.distance")} value={formatDistance(sum.distanceM, locale)} />
        <Kpi icon={Clock} label={t("running_history.totals.time")} value={formatDuration(sum.activeMs)} />
        <Kpi icon={ListChecks} label={t("running_history.totals.runs")} value={formatCount(sum.count, locale)} />
        <Kpi
          hint={t("running_history.totals.avg_pace_hint")}
          icon={Gauge}
          label={t("running_history.totals.avg_pace")}
          value={sum.avgPaceSecPerKm === null ? NO_VALUE : `${formatPace(sum.avgPaceSecPerKm)}${t("running_history.per_km")}`}
        />
        <Kpi
          hint={sum.kcalPartial ? t("running_history.totals.kcal_partial") : null}
          icon={Flame}
          label={t("running_history.totals.kcal")}
          value={kcalValue}
        />
        <Kpi
          hint={sum.stepsPartial ? t("running_history.totals.steps_partial") : null}
          icon={Footprints}
          label={t("running_history.totals.steps")}
          value={sum.steps === null ? NO_VALUE : formatCount(Math.round(sum.steps), locale)}
        />
      </div>

      <div className={sectionClass}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-slate-900 dark:text-white">
            {period === "week" ? t("running_history.totals.chart_week") : t("running_history.totals.chart_month")}
          </h3>
          <div className="flex gap-2" role="group">
            {(["week", "month"] as const).map((value) => (
              <button aria-pressed={period === value} className={chipClass(period === value)} key={value} onClick={() => setPeriod(value)} type="button">
                {value === "week" ? t("running_history.totals.by_week") : t("running_history.totals.by_month")}
              </button>
            ))}
          </div>
        </div>
        <div aria-hidden className="h-56 w-full">
          <ResponsiveContainer height="100%" width="100%">
            <BarChart data={chartData} margin={{ top: 5, right: rtl ? -20 : 8, left: rtl ? 8 : -20, bottom: 5 }}>
              <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                interval="preserveStartEnd"
                minTickGap={8}
                reversed={rtl}
                tick={{ fontSize: 11, fill: colors.textMuted }}
                tickLine={false}
              />
              <YAxis
                allowDecimals
                orientation={rtl ? "right" : "left"}
                tick={{ fontSize: 11, fill: colors.textMuted }}
                tickFormatter={(value: number) => formatDecimal(value, locale, 1)}
                tickLine={false}
                width={44}
              />
              <Tooltip
                contentStyle={{ backgroundColor: colors.tooltipBackground, borderColor: colors.tooltipBorder, color: colors.text, borderRadius: 12 }}
                cursor={{ fill: "rgba(245, 158, 11, 0.1)" }}
                formatter={(_value, _name, entry) => {
                  const payload = entry?.payload as { distanceM: number; count: number } | undefined;
                  return [
                    `${formatDistance(payload?.distanceM ?? 0, locale)} · ${t("running_history.history.runs_count", { count: payload?.count ?? 0 })}`,
                    t("running_history.totals.chart_label"),
                  ];
                }}
              />
              <Bar dataKey="km" fill="#f59e0b" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        {/* Same numbers for screen readers */}
        <ul className="sr-only">
          {chartData.map((row) => (
            <li key={row.key}>
              {row.label}: {formatDistance(row.distanceM, locale)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
