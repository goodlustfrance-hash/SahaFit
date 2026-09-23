import { describe, expect, it } from "vitest";

import {
  canDeleteWorkoutSession,
  decideWorkoutSessionWrite,
  MAX_DERIVED_DURATION_S,
  resolveDurationSeconds,
  toSetData,
} from "./workout-session-ownership";

describe("decideWorkoutSessionWrite", () => {
  it("creates a session whose id does not exist yet", () => {
    expect(decideWorkoutSessionWrite(null, "user-a")).toBe("create");
  });

  it("updates a session owned by the caller", () => {
    expect(decideWorkoutSessionWrite({ userId: "user-a" }, "user-a")).toBe("update");
  });

  it("never touches a session owned by someone else and answers not found", () => {
    expect(decideWorkoutSessionWrite({ userId: "user-b" }, "user-a")).toBe("not_found");
  });
});

describe("canDeleteWorkoutSession", () => {
  it("lets only the owner delete", () => {
    expect(canDeleteWorkoutSession({ userId: "user-a" }, "user-a")).toBe(true);
    expect(canDeleteWorkoutSession({ userId: "user-b" }, "user-a")).toBe(false);
    expect(canDeleteWorkoutSession(null, "user-a")).toBe(false);
  });
});

describe("resolveDurationSeconds", () => {
  const startedAt = "2026-09-23T10:00:00.000Z";

  it("keeps a positive duration sent by the client, rounded to the second", () => {
    expect(resolveDurationSeconds({ duration: 1800.4, startedAt })).toBe(1800);
  });

  it("derives it from the start and end times when the client sent none or 0", () => {
    expect(resolveDurationSeconds({ startedAt, endedAt: "2026-09-23T10:45:30.000Z" })).toBe(2730);
    expect(resolveDurationSeconds({ duration: 0, startedAt, endedAt: "2026-09-23T10:10:00.000Z" })).toBe(600);
  });

  it("returns null when it cannot be known", () => {
    expect(resolveDurationSeconds({ startedAt })).toBeNull();
    expect(resolveDurationSeconds({ startedAt, endedAt: "not a date" })).toBeNull();
    expect(resolveDurationSeconds({ startedAt, endedAt: "2026-09-23T09:00:00.000Z" })).toBeNull();
    const tooLong = new Date(Date.parse(startedAt) + (MAX_DERIVED_DURATION_S + 1) * 1000).toISOString();
    expect(resolveDurationSeconds({ startedAt, endedAt: tooLong })).toBeNull();
    expect(resolveDurationSeconds({ duration: Number.NaN, startedAt })).toBeNull();
  });
});

describe("toSetData", () => {
  it("drops the client set id and takes the first type as the main type", () => {
    const data = toSetData({
      id: "ex-1-set-1",
      setIndex: 0,
      types: ["WEIGHT", "REPS"],
      valuesInt: [60, 10],
      units: ["kg"],
      completed: true,
    });
    expect(data).not.toHaveProperty("id");
    expect(data).toEqual({
      setIndex: 0,
      types: ["WEIGHT", "REPS"],
      valuesInt: [60, 10],
      valuesSec: undefined,
      units: ["kg"],
      completed: true,
      type: "WEIGHT",
    });
  });

  it("uses NA when the set has no type", () => {
    expect(toSetData({ setIndex: 1, types: [], completed: false }).type).toBe("NA");
  });
});
