import { NextRequest, NextResponse } from "next/server";

import { WeightProgressionResponse } from "@/shared/types/statistics.types";
import { toWeightProgression } from "@/features/statistics/lib/statistics-api";
import {
  authorizeStatisticsRequest,
  loadExerciseProgress,
  statisticsError,
  STATISTICS_NO_STORE_HEADERS,
} from "@/features/statistics/lib/exercise-statistics.server";

/** Heaviest completed set per day of the exercise, in kg (sets logged in lbs are converted). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ exerciseId: string }> }) {
  try {
    const authorized = await authorizeStatisticsRequest(request);
    if (!authorized.ok) return authorized.response;

    const { exerciseId } = await params;
    const progress = await loadExerciseProgress(authorized.userId, exerciseId, authorized.timeframe);
    const data = toWeightProgression(progress);

    const response: WeightProgressionResponse & { unit: "kg" } = {
      exerciseId,
      timeframe: authorized.timeframe,
      unit: "kg",
      data,
      count: data.length,
    };
    return NextResponse.json(response, { headers: STATISTICS_NO_STORE_HEADERS });
  } catch (error) {
    console.error("Error fetching weight progression:", error instanceof Error ? error.name : "unknown");
    return statisticsError("INTERNAL_SERVER_ERROR", "Failed to fetch weight progression", 500);
  }
}
