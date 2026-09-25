import { NextRequest, NextResponse } from "next/server";

import { VolumeResponse } from "@/shared/types/statistics.types";
import { toVolume, VOLUME_CALCULATION_NOTE, volumeUnit } from "@/features/statistics/lib/statistics-api";
import {
  authorizeStatisticsRequest,
  loadExerciseProgress,
  statisticsError,
  STATISTICS_NO_STORE_HEADERS,
} from "@/features/statistics/lib/exercise-statistics.server";

/**
 * Weekly volume of the exercise (weeks with at least one set). Reps, weights and seconds are never summed together: the
 * unit follows what was logged (see VOLUME_CALCULATION_NOTE and the `unit` field).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ exerciseId: string }> }) {
  try {
    const authorized = await authorizeStatisticsRequest(request);
    if (!authorized.ok) return authorized.response;

    const { exerciseId } = await params;
    const progress = await loadExerciseProgress(authorized.userId, exerciseId, authorized.timeframe);
    const data = toVolume(progress);

    const response: VolumeResponse & { unit: ReturnType<typeof volumeUnit> } = {
      exerciseId,
      timeframe: authorized.timeframe,
      unit: volumeUnit(progress.metric),
      data,
      count: data.length,
      calculationNote: VOLUME_CALCULATION_NOTE,
    };
    return NextResponse.json(response, { headers: STATISTICS_NO_STORE_HEADERS });
  } catch (error) {
    console.error("Error fetching volume data:", error instanceof Error ? error.name : "unknown");
    return statisticsError("INTERNAL_SERVER_ERROR", "Failed to fetch volume data", 500);
  }
}
