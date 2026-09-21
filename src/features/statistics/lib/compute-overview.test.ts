import { describe, expect, it } from "vitest";

import { computeOverview } from "./compute-overview";

import type { WorkoutSession } from "@/shared/lib/workout-session/types/workout-session";


const session = (startedAt: string, endedAt: string | undefined, sets: Array<[number, number, boolean]>): WorkoutSession =>
  ({
    id: startedAt,
    userId: "u1",
    startedAt,
    endedAt,
    muscles: [],
    exercises: [
      {
        id: "squat",
        name: "Squat",
        nameEn: "Squat",
        order: 0,
        sets: sets.map(([weight, reps, completed], setIndex) => ({
          id: `${setIndex}`,
          setIndex,
          types: ["WEIGHT", "REPS"],
          valuesInt: [weight, reps],
          units: ["kg"],
          completed,
        })),
      },
    ],
  }) as unknown as WorkoutSession;

describe("computeOverview", () => {
  const now = new Date("2026-09-23T12:00:00"); // a Wednesday

  it("returns zeros without sessions", () => {
    const overview = computeOverview([], now);
    expect(overview.totalSessions).toBe(0);
    expect(overview.weeks).toHaveLength(8);
  });

  it("counts finished sessions, time, volume and completed sets only", () => {
    const overview = computeOverview(
      [
        session("2026-09-22T18:00:00", "2026-09-22T19:00:00", [
          [100, 5, true],
          [100, 5, true],
          [100, 5, false],
        ]),
        session("2026-09-23T08:00:00", undefined, [[50, 10, true]]),
      ],
      now,
    );
    expect(overview.totalSessions).toBe(1);
    expect(overview.totalMinutes).toBe(60);
    expect(overview.totalVolumeKg).toBe(1000);
    expect(overview.totalSets).toBe(2);
    expect(overview.sessionsThisWeek).toBe(1);
    expect(overview.topExercises[0]).toMatchObject({ id: "squat", sets: 2 });
  });

  it("counts consecutive weeks, tolerating an empty current week", () => {
    const overview = computeOverview(
      [session("2026-09-15T18:00:00", "2026-09-15T19:00:00", [[60, 8, true]]), session("2026-09-08T18:00:00", "2026-09-08T19:00:00", [[60, 8, true]])],
      now,
    );
    expect(overview.weekStreak).toBe(2);
    expect(overview.sessionsThisWeek).toBe(0);
  });
});
