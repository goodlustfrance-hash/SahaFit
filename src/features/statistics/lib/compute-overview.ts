import type { WorkoutSession } from "@/shared/lib/workout-session/types/workout-session";

export interface WeekBucket {
  /** ISO date of the Monday of the week */
  weekStart: string;
  sessions: number;
}

export interface TopExercise {
  id: string;
  name: string;
  nameEn: string;
  sessions: number;
  sets: number;
}

export interface StatisticsOverviewData {
  totalSessions: number;
  sessionsThisWeek: number;
  totalMinutes: number;
  totalVolumeKg: number;
  totalSets: number;
  /** Consecutive weeks, up to the current one, with at least one session */
  weekStreak: number;
  weeks: WeekBucket[];
  topExercises: TopExercise[];
}

const LBS_TO_KG = 0.45359237;
const MAX_SESSION_MINUTES = 240;

function mondayOf(date: Date): Date {
  const monday = new Date(date);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

/**
 * Training minutes of one session. The saved duration (seconds, pauses excluded, e.g. a HIIT timer) is the truth when
 * present; otherwise the wall span start → end is the only information (the builder never sets a duration).
 * NaN when neither is usable, which the caller skips.
 */
function sessionMinutes(durationSeconds: number | undefined, started: Date, ended: Date): number {
  if (typeof durationSeconds === "number" && Number.isFinite(durationSeconds) && durationSeconds > 0) return durationSeconds / 60;
  return (ended.getTime() - started.getTime()) / 60000;
}

/** Summary of every finished session: totals, weekly regularity and most trained exercises. */
export function computeOverview(sessions: WorkoutSession[], now: Date = new Date(), weekCount = 8): StatisticsOverviewData {
  const finished = sessions.filter((session) => Boolean(session.endedAt));

  const thisMonday = mondayOf(now);
  const weeks: WeekBucket[] = Array.from({ length: weekCount }, (_, i) => {
    const start = new Date(thisMonday);
    start.setDate(start.getDate() - 7 * (weekCount - 1 - i));
    return { weekStart: start.toISOString(), sessions: 0 };
  });
  const weekIndex = new Map(weeks.map((week, i) => [mondayOf(new Date(week.weekStart)).getTime(), i]));
  const activeWeeks = new Set<number>();

  let totalMinutes = 0;
  let totalVolumeKg = 0;
  let totalSets = 0;
  const exercises = new Map<string, TopExercise>();

  for (const session of finished) {
    const started = new Date(session.startedAt);
    const ended = new Date(session.endedAt as string);
    const minutes = sessionMinutes(session.duration, started, ended);
    if (minutes > 0) totalMinutes += Math.min(minutes, MAX_SESSION_MINUTES);

    const monday = mondayOf(ended).getTime();
    activeWeeks.add(monday);
    const bucket = weekIndex.get(monday);
    if (bucket !== undefined) weeks[bucket].sessions++;

    for (const exercise of session.exercises ?? []) {
      const doneSets = (exercise.sets ?? []).filter((set) => set.completed);
      if (doneSets.length === 0) continue;
      totalSets += doneSets.length;

      const entry = exercises.get(exercise.id) ?? {
        id: exercise.id,
        name: exercise.name,
        nameEn: exercise.nameEn ?? exercise.name,
        sessions: 0,
        sets: 0,
      };
      entry.sessions++;
      entry.sets += doneSets.length;
      exercises.set(exercise.id, entry);

      for (const set of doneSets) {
        const weightIndex = set.types.indexOf("WEIGHT");
        const repsIndex = set.types.indexOf("REPS");
        if (weightIndex === -1 || repsIndex === -1) continue;
        const weight = set.valuesInt?.[weightIndex] ?? 0;
        const reps = set.valuesInt?.[repsIndex] ?? 0;
        const factor = set.units?.[weightIndex] === "lbs" ? LBS_TO_KG : 1;
        totalVolumeKg += weight * factor * reps;
      }
    }
  }

  // The streak may start last week when nothing has been done yet this week
  let weekStreak = 0;
  const cursor = new Date(thisMonday);
  if (!activeWeeks.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 7);
  while (activeWeeks.has(mondayOf(cursor).getTime())) {
    weekStreak++;
    cursor.setDate(cursor.getDate() - 7);
  }

  return {
    totalSessions: finished.length,
    sessionsThisWeek: weeks[weeks.length - 1]?.sessions ?? 0,
    totalMinutes: Math.round(totalMinutes),
    totalVolumeKg: Math.round(totalVolumeKg),
    totalSets,
    weekStreak,
    weeks,
    topExercises: [...exercises.values()].sort((a, b) => b.sets - a.sets).slice(0, 5),
  };
}
