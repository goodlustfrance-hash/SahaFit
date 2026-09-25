import { describe, expect, it } from "vitest";

import { workoutSessionSyncSchema } from "./workout-session-sync.schema";

const sessionWithSet = (set: Record<string, unknown>) => ({
  id: "1758560000000",
  startedAt: "2026-09-22T18:00:00.000Z",
  endedAt: "2026-09-22T19:00:00.000Z",
  status: "completed",
  muscles: [],
  exercises: [{ id: "squat", order: 0, sets: [{ setIndex: 0, types: ["REPS", "WEIGHT"], completed: true, ...set }] }],
});

describe("workoutSessionSyncSchema", () => {
  it("accepts the holes of a local copy (null) and stores them as no value and kg", () => {
    // Unit picked for the WEIGHT column (index 1) and weight typed with the reps left empty
    const parsed = workoutSessionSyncSchema.safeParse(sessionWithSet({ valuesInt: [null, 60], valuesSec: [], units: [null, "lbs"] }));
    expect(parsed.success).toBe(true);
    const set = parsed.success ? parsed.data.exercises[0].sets[0] : null;
    expect(set?.valuesInt).toEqual([0, 60]);
    expect(set?.units).toEqual(["kg", "lbs"]);
  });

  it("keeps complete sets as they are and still rejects invalid values", () => {
    const parsed = workoutSessionSyncSchema.safeParse(sessionWithSet({ valuesInt: [8, 60], valuesSec: [0, 0], units: ["kg", "lbs"] }));
    expect(parsed.success && parsed.data.exercises[0].sets[0]).toMatchObject({ valuesInt: [8, 60], valuesSec: [0, 0], units: ["kg", "lbs"] });
    expect(workoutSessionSyncSchema.safeParse(sessionWithSet({ valuesInt: ["8"] })).success).toBe(false);
    expect(workoutSessionSyncSchema.safeParse(sessionWithSet({ units: ["stone"] })).success).toBe(false);
  });

  it("accepts sets without values or units", () => {
    expect(workoutSessionSyncSchema.safeParse(sessionWithSet({})).success).toBe(true);
  });
});
