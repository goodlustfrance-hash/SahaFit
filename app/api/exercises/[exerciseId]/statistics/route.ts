import { NextRequest, NextResponse } from "next/server";

import { ExerciseStatisticsResponse } from "@/shared/types/statistics.types";
import { toOneRepMax, toVolume, toWeightProgression, volumeUnit } from "@/features/statistics/lib/statistics-api";
import {
  authorizeStatisticsRequest,
  loadExerciseProgress,
  statisticsError,
  STATISTICS_NO_STORE_HEADERS,
} from "@/features/statistics/lib/exercise-statistics.server";

/** The three series of the exercise in one request (same values as the weight-progression, one-rep-max and volume routes). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ exerciseId: string }> }) {
  try {
    const authorized = await authorizeStatisticsRequest(request);
    if (!authorized.ok) return authorized.response;

    const { exerciseId } = await params;
    const progress = await loadExerciseProgress(authorized.userId, exerciseId, authorized.timeframe);

    const response: ExerciseStatisticsResponse & { metric: typeof progress.metric; volumeUnit: ReturnType<typeof volumeUnit> } = {
      exerciseId,
      timeframe: authorized.timeframe,
      metric: progress.metric,
      volumeUnit: volumeUnit(progress.metric),
      statistics: {
        weightProgression: toWeightProgression(progress),
        estimatedOneRepMax: toOneRepMax(progress),
        volume: toVolume(progress),
      },
    };
    return NextResponse.json(response, { headers: STATISTICS_NO_STORE_HEADERS });
  } catch (error) {
    console.error("Error fetching exercise statistics:", error instanceof Error ? error.name : "unknown");
    return statisticsError("INTERNAL_SERVER_ERROR", "Failed to fetch statistics", 500);
  }
}
