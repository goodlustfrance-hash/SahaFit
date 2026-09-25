"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useCurrentLocale, useI18n } from "locales/client";

import { formatShortDay } from "../lib/format";
import { useChartTheme } from "../hooks/use-chart-theme";

import type { ProgressWeek } from "../lib/exercise-progress";

import { cn } from "@/shared/lib/utils";

interface VolumeChartProps {
  title: string;
  /** Every week of the period, oldest first (empty weeks included, so that gaps show) */
  weeks: ProgressWeek[];
  formatValue: (value: number) => string;
  /** Axis labels, when shorter than formatValue (compact numbers) */
  formatTick?: (value: number) => string;
  /** How the value is computed */
  note?: string;
  color?: string;
  /** Shown instead of the chart when every week is empty */
  emptyTitle: string;
  emptyHint?: string;
  height?: number;
  className?: string;
}

/** Weekly total of one exercise: weight × reps, reps or time. Bars are labelled with the Monday of their week. */
export function VolumeChart({
  title,
  weeks,
  formatValue,
  formatTick,
  note,
  color = "#10B981",
  emptyTitle,
  emptyHint,
  height = 240,
  className,
}: VolumeChartProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const { colors } = useChartTheme();
  const data = weeks.map((week) => ({ ...week, label: formatShortDay(week.weekStart, locale) }));
  const hasData = weeks.some((week) => week.value > 0);

  return (
    <section className={cn("rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60", className)}>
      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h3>
      {note ? <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p> : null}

      {!hasData ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl bg-slate-100 p-6 text-center dark:bg-slate-900/40" style={{ minHeight: height / 2 }}>
          <p className="font-semibold text-slate-700 dark:text-slate-200">{emptyTitle}</p>
          {emptyHint ? <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{emptyHint}</p> : null}
        </div>
      ) : (
        <div className="mt-4" dir="ltr">
          <ResponsiveContainer height={height} width="100%">
            <BarChart data={data} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
              <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: colors.textMuted }} tickLine={false} />
              <YAxis
                tick={{ fontSize: 11, fill: colors.textMuted }}
                tickFormatter={(value: number) => (formatTick ?? formatValue)(value)}
                tickLine={false}
                width={56}
              />
              <Tooltip
                content={({ active, payload }) => {
                  const week = payload?.[0]?.payload as (typeof data)[number] | undefined;
                  if (!active || !week) return null;
                  return (
                    <div
                      className="rounded-lg border p-3 text-sm shadow-lg"
                      style={{ backgroundColor: colors.tooltipBackground, borderColor: colors.tooltipBorder, color: colors.text }}
                    >
                      <p className="font-medium">{week.label}</p>
                      <p className="font-semibold" style={{ color }}>
                        {formatValue(week.value)}
                      </p>
                      <p style={{ color: colors.textSecondary }}>
                        {week.sets} {t("programs.set", { count: week.sets })}
                      </p>
                    </div>
                  );
                }}
                cursor={{ fill: "rgba(245, 158, 11, 0.1)" }}
              />
              <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
