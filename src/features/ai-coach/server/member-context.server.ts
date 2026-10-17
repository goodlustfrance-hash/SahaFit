import { parseInjuries } from "../model/signals";
import { isLiveCoach } from "./signals.server";

import type { MemberSnapshot } from "../model/prompts";

import { prisma } from "@/shared/lib/prisma";
import { notBannedOwnerWhere } from "@/features/programs/lib/banned-owner";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { getAccess } from "@/features/billing/server/access.server";

const DAY_MS = 24 * 60 * 60 * 1000;

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

function formatPace(secondsPerKm: number | null): string | null {
  if (!secondsPerKm || !Number.isFinite(secondsPerKm) || secondsPerKm <= 0) return null;
  const rounded = Math.round(secondsPerKm);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Program title in the member's language (the programs table keeps one column per language). */
function programTitle(program: { title: string; titleEn: string; titleEs: string; titlePt: string; titleRu: string; titleZhCn: string }, locale: string) {
  const byLocale: Record<string, string> = { en: program.titleEn, es: program.titleEs, pt: program.titlePt, ru: program.titleRu, "zh-CN": program.titleZhCn };
  return byLocale[locale] || program.title;
}

/** Everything the coach knows about the member, read fresh from the database for each message. */
export async function loadMemberSnapshot(userId: string, locale: string, now = new Date()): Promise<MemberSnapshot> {
  const since = new Date(now.getTime() - 30 * DAY_MS);
  const [user, context, workoutsTotal, recentWorkouts, lastWorkout, recentRuns, lastRun, enrollments, access] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { firstName: true, name: true, onboardingPreferences: true },
    }),
    prisma.aiMemberContext.findUnique({ where: { userId } }),
    prisma.workoutSession.count({ where: { userId } }),
    prisma.workoutSession.findMany({ where: { userId, startedAt: { gte: since } }, select: { rating: true } }),
    prisma.workoutSession.findFirst({ where: { userId }, orderBy: { startedAt: "desc" }, select: { startedAt: true } }),
    prisma.runSession.findMany({
      where: { userId, deletedAt: null, startedAt: { gte: since } },
      select: { distanceM: true, manualDistanceM: true },
    }),
    prisma.runSession.findFirst({
      where: { userId, deletedAt: null },
      orderBy: { startedAt: "desc" },
      select: { startedAt: true, distanceM: true, manualDistanceM: true, avgPaceSecPerKm: true },
    }),
    // A banned coach's programs are hidden from the member, so the AI coach does not name them either
    prisma.userProgramEnrollment.findMany({
      where: { userId, isActive: true, completedAt: null, program: notBannedOwnerWhere(now) },
      orderBy: { enrolledAt: "desc" },
      take: 3,
      select: {
        currentWeek: true,
        currentSession: true,
        completedSessions: true,
        program: {
          select: {
            title: true,
            titleEn: true,
            titleEs: true,
            titlePt: true,
            titleRu: true,
            titleZhCn: true,
            owner: { select: { id: true, firstName: true, lastName: true, name: true, onboardingPreferences: true } },
          },
        },
      },
    }),
    getAccess(userId),
  ]);

  const profile = parseFitnessProfile(user?.onboardingPreferences);
  const bmi = profile.heightCm && profile.weightKg ? round1(profile.weightKg / (profile.heightCm / 100) ** 2) : null;
  const ratings = recentWorkouts.map((workout) => workout.rating).filter((rating): rating is number => typeof rating === "number");
  const runKm = recentRuns.reduce((sum, run) => sum + (run.manualDistanceM ?? run.distanceM), 0) / 1000;
  // The member's coach is only an owner who gets their alerts (coachesOf's rule): the AI tells them what that coach sees
  const programs = await Promise.all(
    enrollments.map(async (enrollment) => {
      const owner = enrollment.program.owner;
      const isCoach = owner !== null && owner.id !== userId && (await isLiveCoach(owner));
      const coach = owner && isCoach ? `${owner.firstName} ${owner.lastName}`.trim() || owner.name : null;
      return {
        title: programTitle(enrollment.program, locale),
        week: enrollment.currentWeek,
        session: enrollment.currentSession,
        completedSessions: enrollment.completedSessions,
        coach,
      };
    }),
  );

  return {
    firstName: user?.firstName?.trim() || user?.name?.split(/\s+/)[0] || "",
    locale,
    today: isoDay(now),
    accountType: profile.accountType,
    premium: access.premium,
    profile: {
      age: profile.birthYear ? now.getUTCFullYear() - profile.birthYear : null,
      sex: profile.sex,
      heightCm: profile.heightCm,
      weightKg: profile.weightKg,
      bmi,
      level: profile.fitnessLevel,
      goal: profile.goal,
      disciplines: profile.disciplines,
      weeklyFrequency: profile.weeklyFrequency,
      sessionMinutes: profile.duration,
    },
    activity: {
      workoutsLast30Days: recentWorkouts.length,
      workoutsTotal,
      lastWorkoutDate: lastWorkout ? isoDay(lastWorkout.startedAt) : null,
      averageRatingLast30Days: ratings.length ? round1(ratings.reduce((a, b) => a + b, 0) / ratings.length) : null,
      runsLast30Days: recentRuns.length,
      runKmLast30Days: round1(runKm),
      lastRun: lastRun
        ? {
            date: isoDay(lastRun.startedAt),
            km: round1((lastRun.manualDistanceM ?? lastRun.distanceM) / 1000),
            pacePerKm: formatPace(lastRun.avgPaceSecPerKm),
          }
        : null,
    },
    programs,
    memory: {
      summary: context?.summary ?? null,
      injuries: parseInjuries(context?.injuries),
      motivation: context?.motivation ?? null,
    },
  };
}

export type RecentActivityKind = "workouts" | "runs" | "programs";

/** Details the coach asks for with the get_recent_activity tool (the member's own data only). */
export async function loadRecentActivity(userId: string, kind: RecentActivityKind, limit: number, locale: string) {
  const take = Math.min(Math.max(Math.round(limit) || 5, 1), 10);
  if (kind === "workouts") {
    const workouts = await prisma.workoutSession.findMany({
      where: { userId },
      orderBy: { startedAt: "desc" },
      take,
      select: {
        startedAt: true,
        duration: true,
        muscles: true,
        rating: true,
        ratingComment: true,
        exercises: { orderBy: { order: "asc" }, take: 12, select: { exercise: { select: { name: true, nameEn: true } }, _count: { select: { sets: true } } } },
      },
    });
    return workouts.map((workout) => ({
      date: isoDay(workout.startedAt),
      minutes: workout.duration ? Math.round(workout.duration / 60) : null,
      muscles: workout.muscles,
      feeling: workout.rating,
      comment: workout.ratingComment,
      exercises: workout.exercises.map((item) => `${(locale === "fr" ? item.exercise.name : item.exercise.nameEn) || item.exercise.name} (${item._count.sets} sets)`),
    }));
  }
  if (kind === "runs") {
    const runs = await prisma.runSession.findMany({
      where: { userId, deletedAt: null },
      orderBy: { startedAt: "desc" },
      take,
      select: { startedAt: true, distanceM: true, manualDistanceM: true, movingMs: true, activeMs: true, avgPaceSecPerKm: true, activeKcal: true, feeling: true, mode: true },
    });
    return runs.map((run) => ({
      date: isoDay(run.startedAt),
      mode: run.mode,
      km: round1((run.manualDistanceM ?? run.distanceM) / 1000),
      minutes: Math.round((run.movingMs ?? run.activeMs) / 60000),
      pacePerKm: formatPace(run.avgPaceSecPerKm),
      kcal: run.activeKcal ? Math.round(run.activeKcal) : null,
      feeling: run.feeling,
    }));
  }
  const enrollments = await prisma.userProgramEnrollment.findMany({
    where: { userId, program: notBannedOwnerWhere(new Date()) },
    orderBy: { enrolledAt: "desc" },
    take,
    select: {
      enrolledAt: true,
      currentWeek: true,
      currentSession: true,
      completedSessions: true,
      isActive: true,
      completedAt: true,
      program: { select: { title: true, titleEn: true, titleEs: true, titlePt: true, titleRu: true, titleZhCn: true } },
    },
  });
  return enrollments.map((enrollment) => ({
    title: programTitle(enrollment.program, locale),
    since: isoDay(enrollment.enrolledAt),
    week: enrollment.currentWeek,
    session: enrollment.currentSession,
    completedSessions: enrollment.completedSessions,
    status: enrollment.completedAt ? "completed" : enrollment.isActive ? "active" : "paused",
  }));
}
