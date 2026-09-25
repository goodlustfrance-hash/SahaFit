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

  it("uses the saved duration (pauses excluded) when present, else the start to end span, capped", () => {
    const withDuration = (duration: number | undefined, startedAt: string, endedAt: string) =>
      ({ ...session(startedAt, endedAt, [[60, 8, true]]), duration }) as WorkoutSession;
    const overview = (sessions: WorkoutSession[]) => computeOverview(sessions, now).totalMinutes;

    // 25 min of a HIIT run inside a 60 min wall span (long pause)
    expect(overview([withDuration(1500, "2026-09-22T18:00:00", "2026-09-22T19:00:00")])).toBe(25);
    // Builder sessions: duration missing or reset to 0 → wall span
    expect(overview([withDuration(0, "2026-09-22T18:00:00", "2026-09-22T18:45:00")])).toBe(45);
    expect(overview([withDuration(undefined, "2026-09-22T18:00:00", "2026-09-22T18:30:00")])).toBe(30);
    // Invalid durations never reach the total
    expect(overview([withDuration(Number.NaN, "2026-09-22T18:00:00", "2026-09-22T18:10:00")])).toBe(10);
    expect(overview([withDuration(-60, "2026-09-22T18:00:00", "2026-09-22T18:10:00")])).toBe(10);
    expect(overview([withDuration(Infinity, "2026-09-22T18:00:00", "2026-09-22T18:10:00")])).toBe(10);
    // The cap still applies to a saved duration
    expect(overview([withDuration(6 * 3600, "2026-09-22T12:00:00", "2026-09-22T18:00:00")])).toBe(240);
    // Nothing usable → 0, never NaN
    expect(overview([withDuration(undefined, "not a date", "2026-09-22T18:10:00")])).toBe(0);
  });

  it("converts lbs to kg and never turns an empty or broken value into NaN", () => {
    const bench = {
      ...session("2026-09-22T18:00:00", "2026-09-22T19:00:00", []),
      exercises: [
        {
          id: "bench",
          name: "Développé couché",
          nameEn: "Bench press",
          order: 0,
          sets: [
            // Unit picked for the WEIGHT column (index 1): the local copy holds a null at index 0
            { id: "0", setIndex: 0, types: ["REPS", "WEIGHT"], valuesInt: [10, 100], units: [null, "lbs"], completed: true },
            // Weight typed, reps left empty: null in the local copy
            { id: "1", setIndex: 1, types: ["REPS", "WEIGHT"], valuesInt: [null, 50], units: [], completed: true },
            { id: "2", setIndex: 2, types: ["REPS", "WEIGHT"], valuesInt: [-5, 50], units: [], completed: true },
          ],
        },
      ],
    } as unknown as WorkoutSession;
    const overview = computeOverview([bench], now);
    expect(overview.totalVolumeKg).toBe(454); // 10 × 100 lbs = 453.6 kg
    expect(overview.totalSets).toBe(3);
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
