import { NextRequest, NextResponse } from "next/server";

import { OneRepMaxResponse } from "@/shared/types/statistics.types";
import { ONE_REP_MAX_FORMULA, toOneRepMax } from "@/features/statistics/lib/statistics-api";
import {
  authorizeStatisticsRequest,
  loadExerciseProgress,
  statisticsError,
  STATISTICS_NO_STORE_HEADERS,
} from "@/features/statistics/lib/exercise-statistics.server";

/** Best estimated 1RM per day of the exercise (Epley), in kg, from the completed sets with a weight and reps. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ exerciseId: string }> }) {
  try {
    const authorized = await authorizeStatisticsRequest(request);
    if (!authorized.ok) return authorized.response;

    const { exerciseId } = await params;
    const progress = await loadExerciseProgress(authorized.userId, exerciseId, authorized.timeframe);
    const data = toOneRepMax(progress);

    const response: Omit<OneRepMaxResponse, "formula"> & { formula: typeof ONE_REP_MAX_FORMULA.formula; unit: "kg" } = {
      exerciseId,
      timeframe: authorized.timeframe,
      ...ONE_REP_MAX_FORMULA,
      unit: "kg",
      data,
      count: data.length,
    };
    return NextResponse.json(response, { headers: STATISTICS_NO_STORE_HEADERS });
  } catch (error) {
    console.error("Error fetching one-rep max progression:", error instanceof Error ? error.name : "unknown");
    return statisticsError("INTERNAL_SERVER_ERROR", "Failed to fetch one-rep max data", 500);
  }
}
