import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";

import { exerciseProgress, timeframeStart } from "./exercise-progress";

import type { StatisticsErrorResponse } from "@/shared/types/statistics.types";
import type { ExerciseProgress, ProgressExerciseLike } from "./exercise-progress";

import { prisma } from "@/shared/lib/prisma";
import { DEFAULT_TIMEFRAME, STATISTICS_TIMEFRAMES, StatisticsTimeframe } from "@/shared/constants/statistics";
import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";

/**
 * Shared part of the exercise statistics API routes (mobile app): authentication, timeframe, and the progress computed
 * from the server copies of the user's sessions with the same functions as the web page (exercise-progress.ts).
 * Weights are in kg (sets logged in lbs are converted); days and weeks are in the time zone of the server (UTC).
 */

const timeframeSchema = z.enum([
  STATISTICS_TIMEFRAMES.FOUR_WEEKS,
  STATISTICS_TIMEFRAMES.EIGHT_WEEKS,
  STATISTICS_TIMEFRAMES.TWELVE_WEEKS,
  STATISTICS_TIMEFRAMES.ONE_YEAR,
]);

/** Per-user data that changes after every session: never stored by a cache. */
export const STATISTICS_NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

export function statisticsError(error: StatisticsErrorResponse["error"], message: string, status: number) {
  const body: StatisticsErrorResponse = { error, message };
  return NextResponse.json(body, { status, headers: STATISTICS_NO_STORE_HEADERS });
}

/** The signed-in user and the requested timeframe, or the error response to send (401, 400). */
export async function authorizeStatisticsRequest(
  request: NextRequest,
): Promise<{ ok: true; userId: string; timeframe: StatisticsTimeframe } | { ok: false; response: NextResponse }> {
  const session = await getMobileCompatibleSession(request);
  const userId = session?.user?.id;
  if (!userId) return { ok: false, response: statisticsError("UNAUTHORIZED", "Authentication required", 401) };

  const parsed = timeframeSchema.safeParse(request.nextUrl.searchParams.get("timeframe") || DEFAULT_TIMEFRAME);
  if (!parsed.success) return { ok: false, response: statisticsError("INVALID_PARAMETERS", "Invalid timeframe parameter", 400) };

  return { ok: true, userId, timeframe: parsed.data };
}

/** Progress of one exercise for `userId` over the timeframe, weights in kg. */
export async function loadExerciseProgress(
  userId: string,
  exerciseId: string,
  timeframe: StatisticsTimeframe,
  now = new Date(),
): Promise<ExerciseProgress> {
  const rows = await prisma.workoutSessionExercise.findMany({
    where: { exerciseId, workoutSession: { userId, startedAt: { gte: timeframeStart(timeframe, now) } } },
    select: {
      workoutSessionId: true,
      workoutSession: { select: { startedAt: true, endedAt: true } },
      sets: { where: { completed: true }, select: { types: true, valuesInt: true, valuesSec: true, units: true, completed: true } },
    },
  });

  // One session per workout: an exercise can appear twice in the same workout
  const sessions = new Map<string, { id: string; startedAt: Date; endedAt: Date | null; exercises: ProgressExerciseLike[] }>();
  for (const row of rows) {
    const session = sessions.get(row.workoutSessionId) ?? {
      id: row.workoutSessionId,
      startedAt: row.workoutSession.startedAt,
      endedAt: row.workoutSession.endedAt,
      exercises: [],
    };
    session.exercises.push({ id: exerciseId, sets: row.sets });
    sessions.set(row.workoutSessionId, session);
  }

  return exerciseProgress([...sessions.values()], exerciseId, { timeframe, now, unit: "kg" });
}
