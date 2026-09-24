import type { WorkoutSession } from "@/shared/lib/workout-session/types/workout-session";

/** Sessions a week that the home page cheers for (the usual advice for a beginner: three sessions a week). */
export const WEEKLY_GOAL = 3;

export interface WeekProgress {
  /** Finished sessions since Monday 00:00 (local time). */
  sessions: number;
  /** Training minutes of those sessions, rounded. */
  minutes: number;
  /** Monday first: whether the day has at least one finished session. */
  activeDays: boolean[];
  /** Consecutive days with a session, ending today (or yesterday when today has none yet). */
  dayStreak: number;
  /** Share of the weekly goal, 0 to 1. */
  goalRatio: number;
}

const DAY_MS = 86_400_000;
const MAX_SESSION_MINUTES = 240;

const startOfDay = (date: Date): Date => {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
};

const mondayOf = (date: Date): Date => {
  const monday = startOfDay(date);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
};

/** Local calendar day key (never the UTC date: a late evening session belongs to that evening). */
const dayKey = (date: Date): string => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

function minutesOf(session: WorkoutSession, started: Date, ended: Date): number {
  const duration = session.duration;
  const minutes = typeof duration === "number" && Number.isFinite(duration) && duration > 0 ? duration / 60 : (ended.getTime() - started.getTime()) / 60000;
  return Number.isFinite(minutes) && minutes > 0 ? Math.min(minutes, MAX_SESSION_MINUTES) : 0;
}

/** The home page's weekly card: sessions, minutes and active days of the current week, and the day streak. */
export function computeWeekProgress(sessions: readonly WorkoutSession[], now: Date = new Date()): WeekProgress {
  const monday = mondayOf(now);
  const activeDays = Array.from({ length: 7 }, () => false);
  const days = new Set<string>();
  let count = 0;
  let minutes = 0;

  for (const session of sessions) {
    if (!session.endedAt) continue;
    const started = new Date(session.startedAt);
    const ended = new Date(session.endedAt);
    if (Number.isNaN(started.getTime()) || Number.isNaN(ended.getTime()) || started.getTime() > now.getTime()) continue;
    days.add(dayKey(started));
    if (started.getTime() < monday.getTime()) continue;
    count++;
    minutes += minutesOf(session, started, ended);
    activeDays[(started.getDay() + 6) % 7] = true;
  }

  // Today without a session yet does not break the streak: it counts from yesterday
  let cursor = startOfDay(now);
  if (!days.has(dayKey(cursor))) cursor = new Date(cursor.getTime() - DAY_MS);
  let dayStreak = 0;
  while (days.has(dayKey(cursor))) {
    dayStreak++;
    cursor = startOfDay(new Date(cursor.getTime() - DAY_MS / 2));
  }

  return { sessions: count, minutes: Math.round(minutes), activeDays, dayStreak, goalRatio: Math.min(1, count / WEEKLY_GOAL) };
}
