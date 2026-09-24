"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useMemo } from "react";
import { CalendarCheck, Clock, Dumbbell, Flame, Layers, Weight } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { computeOverview } from "../lib/compute-overview";
import { useChartTheme } from "../hooks/use-chart-theme";

import { formatDate } from "@/shared/lib/date";
import { paths } from "@/shared/constants/paths";
import { useWorkoutSessions } from "@/features/workout-session/model/use-workout-sessions";
import { Link } from "@/components/ui/link";

export function StatisticsOverview() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const { colors } = useChartTheme();
  const { data: sessions, isLoading } = useWorkoutSessions();

  const overview = useMemo(() => computeOverview(sessions ?? []), [sessions]);
  const numberFormat = useMemo(() => new Intl.NumberFormat(locale), [locale]);

  if (isLoading) {
    return <div className="mb-10 h-40 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />;
  }

  if (overview.totalSessions === 0) {
    return (
      <section className="mb-10 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6 text-center">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t("statistics_overview.empty_title")}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-300">{t("statistics_overview.empty_description")}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Link className="rounded-full bg-amber-500 px-5 py-2 font-semibold text-amber-950 !no-underline hover:bg-amber-400" href={paths.workout}>
            {t("statistics_overview.start_session")}
          </Link>
          <Link
            className="rounded-full border border-amber-500 px-5 py-2 font-semibold text-amber-700 !no-underline hover:bg-amber-500/10 dark:text-amber-300"
            href="/programs"
          >
            {t("statistics_overview.browse_programs")}
          </Link>
        </div>
      </section>
    );
  }

  const hours = Math.floor(overview.totalMinutes / 60);
  const minutes = overview.totalMinutes % 60;
  const cards = [
    { icon: Dumbbell, label: t("statistics_overview.total_sessions"), value: numberFormat.format(overview.totalSessions) },
    { icon: CalendarCheck, label: t("statistics_overview.this_week"), value: numberFormat.format(overview.sessionsThisWeek) },
    { icon: Flame, label: t("statistics_overview.week_streak"), value: numberFormat.format(overview.weekStreak) },
    { icon: Clock, label: t("statistics_overview.total_time"), value: hours > 0 ? `${hours} h ${minutes.toString().padStart(2, "0")}` : `${minutes} min` },
    { icon: Weight, label: t("statistics_overview.total_volume"), value: `${numberFormat.format(overview.totalVolumeKg)} kg` },
    { icon: Layers, label: t("statistics_overview.total_sets"), value: numberFormat.format(overview.totalSets) },
  ];

  const chartData = overview.weeks.map((week) => ({ label: formatDate(week.weekStart, locale, "D MMM"), sessions: week.sessions }));

  return (
    <section className="mb-10 space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {cards.map(({ icon: Icon, label, value }) => (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60" key={label}>
            <Icon className="mb-2 h-5 w-5 text-amber-500" />
            <p className="text-2xl font-black text-slate-900 dark:text-white">{value}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
        <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">{t("statistics_overview.sessions_per_week")}</h2>
        <ResponsiveContainer height={220} width="100%">
          <BarChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
            <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: colors.textMuted }} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: colors.textMuted }} tickLine={false} />
            <Tooltip
              contentStyle={{ backgroundColor: colors.tooltipBackground, borderColor: colors.tooltipBorder, color: colors.text, borderRadius: 8 }}
              cursor={{ fill: "rgba(245, 158, 11, 0.1)" }}
              formatter={(value: number) => [value, t("statistics_overview.sessions")]}
            />
            <Bar dataKey="sessions" fill="#f59e0b" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {overview.topExercises.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
          <h2 className="mb-3 text-lg font-semibold text-slate-900 dark:text-white">{t("statistics_overview.top_exercises")}</h2>
          <ol className="space-y-2">
            {overview.topExercises.map((exercise, index) => (
              <li className="flex items-center gap-3" key={exercise.id}>
                <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-amber-500 text-sm font-bold text-amber-950">
                  {index + 1}
                </span>
                <span className="flex-1 truncate font-medium text-slate-800 dark:text-slate-100">
                  {locale === "fr" ? exercise.name : exercise.nameEn}
                </span>
                <span className="flex-none text-sm text-slate-500 dark:text-slate-400">
                  {exercise.sets} {t("programs.set", { count: exercise.sets })}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
