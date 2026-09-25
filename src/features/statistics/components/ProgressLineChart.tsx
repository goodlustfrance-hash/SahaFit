"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useCurrentLocale } from "locales/client";

import { formatLongDay, formatShortDay } from "../lib/format";
import { useChartTheme } from "../hooks/use-chart-theme";

import type { ProgressPoint } from "../lib/exercise-progress";

import { cn } from "@/shared/lib/utils";

interface ProgressLineChartProps {
  title: string;
  /** One point per training day, oldest first */
  points: ProgressPoint[];
  formatValue: (value: number) => string;
  /** Axis labels, when shorter than formatValue (compact numbers) */
  formatTick?: (value: number) => string;
  color: string;
  /** Short explanation under the title (e.g. the 1RM formula) */
  note?: string;
  /** Shown instead of the chart when there is no point: never a fake curve */
  emptyTitle: string;
  emptyHint?: string;
  height?: number;
  className?: string;
}

/** Best value per training day of one exercise (heaviest set, estimated 1RM, most reps, longest set). */
export function ProgressLineChart({
  title,
  points,
  formatValue,
  formatTick,
  color,
  note,
  emptyTitle,
  emptyHint,
  height = 240,
  className,
}: ProgressLineChartProps) {
  const locale = useCurrentLocale();
  const { colors } = useChartTheme();
  const data = points.map((point) => ({
    ...point,
    label: formatShortDay(point.date, locale),
    longLabel: formatLongDay(point.date, locale),
  }));

  return (
    <section className={cn("rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60", className)}>
      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h3>
      {note ? <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p> : null}

      {data.length === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl bg-slate-100 p-6 text-center dark:bg-slate-900/40" style={{ minHeight: height / 2 }}>
          <p className="font-semibold text-slate-700 dark:text-slate-200">{emptyTitle}</p>
          {emptyHint ? <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{emptyHint}</p> : null}
        </div>
      ) : (
        <div className="mt-4" dir="ltr">
          <ResponsiveContainer height={height} width="100%">
            <LineChart data={data} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
              <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: colors.textMuted }} tickLine={false} />
              <YAxis
                domain={["auto", "auto"]}
                tick={{ fontSize: 11, fill: colors.textMuted }}
                tickFormatter={(value: number) => (formatTick ?? formatValue)(value)}
                tickLine={false}
                width={56}
              />
              <Tooltip
                content={({ active, payload }) => {
                  const point = payload?.[0]?.payload as (typeof data)[number] | undefined;
                  if (!active || !point) return null;
                  return (
                    <div
                      className="rounded-lg border p-3 text-sm shadow-lg"
                      style={{ backgroundColor: colors.tooltipBackground, borderColor: colors.tooltipBorder, color: colors.text }}
                    >
                      <p className="font-medium">{point.longLabel}</p>
                      <p className="font-semibold" style={{ color }}>
                        {formatValue(point.value)}
                      </p>
                    </div>
                  );
                }}
              />
              <Line activeDot={{ r: 6, fill: color }} dataKey="value" dot={{ fill: color, r: 4 }} stroke={color} strokeWidth={2} type="monotone" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
