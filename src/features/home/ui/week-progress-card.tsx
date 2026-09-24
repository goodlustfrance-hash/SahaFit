"use client";

import { useMemo } from "react";
import { ChevronRight, Flame, Timer } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { computeWeekProgress, WEEKLY_GOAL } from "../lib/week-progress";

import { cn } from "@/shared/lib/utils";
import { useWorkoutSessions } from "@/features/workout-session/model/use-workout-sessions";
import { Link } from "@/components/ui/link";

const RING_RADIUS = 30;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** Monday first, in the page language ("L M M J V S D" in French). */
function dayLetters(locale: string): string[] {
  const monday = new Date(2026, 8, 21);
  return Array.from({ length: 7 }, (_, i) =>
    new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i).toLocaleDateString(locale, { weekday: "narrow" }),
  );
}

/**
 * The week at a glance, to make training a game: a ring toward the weekly goal, the days trained this week and the day
 * streak. Sessions of every kind saved in the workout history (builder, HIIT, rounds, programs); runs have their own page.
 */
export function WeekProgressCard() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const { data: sessions, isLoading } = useWorkoutSessions();
  const progress = useMemo(() => computeWeekProgress(sessions ?? []), [sessions]);
  const letters = useMemo(() => dayLetters(locale), [locale]);
  const today = (new Date().getDay() + 6) % 7;

  const message =
    progress.sessions === 0
      ? t("home.week.empty")
      : progress.sessions >= WEEKLY_GOAL
        ? t("home.week.goal_reached")
        : t("home.week.progress", { n: WEEKLY_GOAL - progress.sessions });

  return (
    <section
      aria-labelledby="home-week-title"
      className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800/60"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-black text-slate-900 dark:text-white" id="home-week-title">
          {t("home.week.title")}
        </h2>
        <Link
          className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-amber-700 !no-underline hover:text-amber-600 dark:text-amber-300"
          href="/statistics"
        >
          {t("home.week.see_stats")}
          <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
        </Link>
      </div>

      {isLoading ? (
        <p aria-busy className="mt-3 h-20 animate-pulse rounded-2xl bg-slate-100 text-sm text-transparent dark:bg-slate-700/50">
          {t("home.week.loading")}
        </p>
      ) : (
        <div className="mt-3 flex items-center gap-4">
          <div aria-label={t("home.week.ring_label", { count: progress.sessions, goal: WEEKLY_GOAL })} className="relative h-20 w-20 flex-none" role="img">
            <svg aria-hidden className="h-20 w-20 -rotate-90" viewBox="0 0 72 72">
              <circle className="stroke-slate-200 dark:stroke-slate-700" cx="36" cy="36" fill="none" r={RING_RADIUS} strokeWidth="8" />
              <circle
                className="stroke-amber-500 transition-[stroke-dashoffset] duration-700"
                cx="36"
                cy="36"
                fill="none"
                r={RING_RADIUS}
                strokeDasharray={RING_LENGTH}
                strokeDashoffset={RING_LENGTH * (1 - progress.goalRatio)}
                strokeLinecap="round"
                strokeWidth="8"
              />
            </svg>
            <span aria-hidden className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className="text-xl font-black text-slate-900 dark:text-white">
                {progress.sessions}/{WEEKLY_GOAL}
              </span>
              <span className="mt-0.5 text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">{t("home.week.sessions_unit")}</span>
            </span>
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <ol className="flex justify-between gap-1">
              {letters.map((letter, index) => (
                <li className="flex flex-col items-center gap-1" key={index}>
                  <span className={cn("text-[11px] font-bold", index === today ? "text-amber-600 dark:text-amber-300" : "text-slate-400")}>{letter}</span>
                  <span
                    className={cn(
                      "h-3 w-3 rounded-full",
                      progress.activeDays[index] ? "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.7)]" : "bg-slate-200 dark:bg-slate-700",
                      index === today && "ring-2 ring-amber-400/60 ring-offset-1 ring-offset-white dark:ring-offset-slate-800",
                    )}
                  />
                </li>
              ))}
            </ol>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-slate-700 dark:text-slate-200">
              <span className="inline-flex items-center gap-1">
                <Flame aria-hidden className={cn("h-4 w-4", progress.dayStreak > 0 ? "text-orange-500" : "text-slate-400")} />
                {t("home.week.streak", { count: progress.dayStreak })}
              </span>
              <span className="inline-flex items-center gap-1">
                <Timer aria-hidden className="h-4 w-4 text-amber-500" />
                {t("home.week.minutes", { n: progress.minutes })}
              </span>
            </p>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{message}</p>
          </div>
        </div>
      )}
    </section>
  );
}
