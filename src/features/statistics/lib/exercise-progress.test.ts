import { describe, expect, it } from "vitest";

import { estimateOneRepMax, exerciseProgress, timeframeStart, trainedExercises, uniqueSessions } from "./exercise-progress";

import type { ProgressSessionLike, ProgressSetLike } from "./exercise-progress";

// Dates are built in local time, like the statistics: the tests pass in every time zone
const at = (month: number, day: number, hour = 18) => new Date(2026, month - 1, day, hour).toISOString();
const now = new Date(2026, 8, 23, 12); // Wednesday 23 September 2026

const weighted = (weight: number, reps: number, unit: "kg" | "lbs" = "kg", completed = true): ProgressSetLike => ({
  types: ["WEIGHT", "REPS"],
  valuesInt: [weight, reps],
  valuesSec: [],
  units: [unit],
  completed,
});
const repsOnly = (reps: number): ProgressSetLike => ({ types: ["REPS"], valuesInt: [reps], valuesSec: [], units: [], completed: true });
// The HIIT timer and the guided bag rounds save TIME sets: minutes in valuesInt, seconds in valuesSec
const timed = (seconds: number): ProgressSetLike => ({
  types: ["TIME"],
  valuesInt: [Math.floor(seconds / 60)],
  valuesSec: [seconds % 60],
  units: [],
  completed: true,
});

let sessionCount = 0;
const session = (startedAt: string, exercises: Array<[string, ProgressSetLike[]]>, finished = true): ProgressSessionLike => ({
  id: `session-${++sessionCount}`,
  startedAt,
  endedAt: finished ? new Date(new Date(startedAt).getTime() + 3600_000).toISOString() : undefined,
  exercises: exercises.map(([id, sets]) => ({ id, name: id, nameEn: id, sets })),
});

const eightWeeks = { timeframe: "8weeks" as const, now, unit: "kg" as const };
const weekOf = (month: number, day: number) => new Date(2026, month - 1, day).toISOString();

describe("estimateOneRepMax", () => {
  it("uses Epley, a single rep being the max itself", () => {
    expect(estimateOneRepMax(100, 5)).toBeCloseTo(116.67, 2);
    expect(estimateOneRepMax(100, 10)).toBeCloseTo(133.33, 2);
    expect(estimateOneRepMax(100, 1)).toBe(100);
  });

  it("returns 0 without a weight or reps, never NaN", () => {
    expect(estimateOneRepMax(0, 5)).toBe(0);
    expect(estimateOneRepMax(100, 0)).toBe(0);
    expect(estimateOneRepMax(Number.NaN, 5)).toBe(0);
    expect(estimateOneRepMax(100, Infinity)).toBe(0);
  });
});

describe("timeframeStart", () => {
  it("starts on the Monday of the oldest week of the period (current week included)", () => {
    expect(timeframeStart("4weeks", now)).toEqual(new Date(2026, 7, 31));
    expect(timeframeStart("8weeks", now)).toEqual(new Date(2026, 7, 3));
    expect(timeframeStart("12weeks", now)).toEqual(new Date(2026, 6, 6));
    expect(timeframeStart("1year", now)).toEqual(new Date(2025, 8, 29));
  });
});

describe("uniqueSessions", () => {
  it("keeps one copy of a session both on this device and on the server", () => {
    const local = { id: "1", serverId: "1", status: "completed" };
    const server = { id: "1" };
    const other = { id: "2" };
    expect(uniqueSessions([local, server, other])).toEqual([local, other]);
  });

  it("recognises a local copy by its server id", () => {
    const local = { id: "local-9", serverId: "srv-9" };
    const server = { id: "srv-9" };
    expect(uniqueSessions([local, server])).toEqual([local]);
    expect(uniqueSessions([server, local])).toEqual([server]);
  });
});

describe("exerciseProgress", () => {
  it("charts the heaviest set, the best 1RM and the weekly volume of a weighted exercise", () => {
    const sessions = [
      session(at(9, 22), [
        ["squat", [weighted(100, 5), weighted(110, 3), weighted(120, 1, "kg", false)]],
        ["bench", [weighted(200, 1)]],
      ]),
      // Second session the same day: the day keeps its best values, the week adds the volume
      session(at(9, 22, 20), [["squat", [weighted(105, 5)]]]),
      // Logged in lbs: converted
      session(at(9, 15), [["squat", [weighted(220, 5, "lbs")]]]),
      // Not finished: left out
      session(at(9, 23, 8), [["squat", [weighted(200, 1)]]], false),
    ];

    const progress = exerciseProgress(sessions, "squat", eightWeeks);

    expect(progress.metric).toBe("weight");
    expect(progress.sessionCount).toBe(3);
    expect(progress.best).toEqual([
      { date: weekOf(9, 15), value: 99.8 },
      { date: weekOf(9, 22), value: 110 },
    ]);
    expect(progress.oneRepMax.map((point) => point.date)).toEqual([weekOf(9, 15), weekOf(9, 22)]);
    expect(progress.oneRepMax[0].value).toBeCloseTo(116.4, 1);
    expect(progress.oneRepMax[1].value).toBe(122.5); // 105 × (1 + 5 / 30)
    expect(progress.weeks).toHaveLength(8);
    expect(progress.weeks[7]).toEqual({ weekStart: weekOf(9, 21), value: 500 + 330 + 525, sets: 3 });
    expect(progress.weeks[6]).toEqual({ weekStart: weekOf(9, 14), value: 499, sets: 1 });
    expect(progress.weeks.slice(0, 6).every((week) => week.value === 0 && week.sets === 0)).toBe(true);
  });

  it("returns the weights in the requested unit", () => {
    const sessions = [session(at(9, 22), [["squat", [weighted(110, 3)]]]), session(at(9, 15), [["squat", [weighted(220, 5, "lbs")]]])];
    const progress = exerciseProgress(sessions, "squat", { ...eightWeeks, unit: "lbs" });
    expect(progress.best.map((point) => point.value)).toEqual([220, 242.5]);
  });

  it("charts reps for a bodyweight exercise and never adds the HIIT seconds to them", () => {
    const sessions = [
      session(at(9, 22), [["push-ups", [repsOnly(12), repsOnly(15), repsOnly(10)]]]),
      session(at(9, 21), [["push-ups", Array.from({ length: 8 }, () => timed(20))]]),
    ];
    const progress = exerciseProgress(sessions, "push-ups", eightWeeks);
    expect(progress.metric).toBe("reps");
    expect(progress.best).toEqual([{ date: weekOf(9, 22), value: 15 }]);
    expect(progress.oneRepMax).toEqual([]);
    expect(progress.weeks[7]).toMatchObject({ value: 37, sets: 3 });
  });

  it("charts time for an exercise logged by time only (HIIT timer, guided bag rounds, plank)", () => {
    const sessions = [
      session(at(9, 22), [["plank", [timed(90), timed(45)]]]),
      session(at(9, 16), [["bag", [timed(180), timed(180), timed(180)]]]),
      session(at(9, 17), [["plank", [timed(60)]]]),
    ];
    const plank = exerciseProgress(sessions, "plank", eightWeeks);
    expect(plank.metric).toBe("time");
    expect(plank.best).toEqual([
      { date: weekOf(9, 17), value: 60 },
      { date: weekOf(9, 22), value: 90 },
    ]);
    expect(plank.weeks[6]).toMatchObject({ value: 60, sets: 1 });
    expect(plank.weeks[7]).toMatchObject({ value: 135, sets: 2 });

    const bag = exerciseProgress(sessions, "bag", eightWeeks);
    expect(bag.best).toEqual([{ date: weekOf(9, 16), value: 180 }]);
    expect(bag.weeks[6]).toMatchObject({ value: 540, sets: 3 });
  });

  it("keeps a weight chart for sets without reps, with no 1RM and no volume", () => {
    const carry: ProgressSetLike = { types: ["WEIGHT", "TIME"], valuesInt: [32, 1], valuesSec: [0, 0], units: ["kg"], completed: true };
    const progress = exerciseProgress([session(at(9, 22), [["carry", [carry]]])], "carry", eightWeeks);
    expect(progress.metric).toBe("weight");
    expect(progress.best).toEqual([{ date: weekOf(9, 22), value: 32 }]);
    expect(progress.oneRepMax).toEqual([]);
    expect(progress.weeks.every((week) => week.value === 0)).toBe(true);
  });

  it("only counts the sessions of the period, from its first Monday 00:00", () => {
    const sessions = [
      session(new Date(2026, 7, 31, 0, 30).toISOString(), [["squat", [weighted(80, 5)]]]), // first Monday of 4 weeks
      session(new Date(2026, 7, 30, 23, 30).toISOString(), [["squat", [weighted(90, 5)]]]), // the Sunday before
    ];
    const fourWeeks = exerciseProgress(sessions, "squat", { ...eightWeeks, timeframe: "4weeks" });
    expect(fourWeeks.weeks).toHaveLength(4);
    expect(fourWeeks.best.map((point) => point.value)).toEqual([80]);
    expect(exerciseProgress(sessions, "squat", eightWeeks).best.map((point) => point.value)).toEqual([90, 80]);
    expect(exerciseProgress(sessions, "squat", { ...eightWeeks, timeframe: "1year" }).weeks).toHaveLength(52);
  });

  it("adds the sets of an exercise that appears twice in one session", () => {
    const progress = exerciseProgress([session(at(9, 22), [["squat", [weighted(100, 5)]], ["squat", [weighted(100, 5)]]])], "squat", eightWeeks);
    expect(progress.weeks[7]).toMatchObject({ value: 1000, sets: 2 });
  });

  it("has no metric, and no NaN, when the completed sets hold no value", () => {
    const empty: ProgressSetLike = { types: ["REPS", "WEIGHT"], valuesInt: [null, null], valuesSec: [], units: [], completed: true };
    const broken: ProgressSetLike = { types: ["REPS", "WEIGHT"], valuesInt: [-3, Number.NaN], completed: true };
    const progress = exerciseProgress([session(at(9, 22), [["squat", [empty, broken]]])], "squat", eightWeeks);
    expect(progress.metric).toBeNull();
    expect(progress.best).toEqual([]);
    expect(progress.sessionCount).toBe(0);
    expect(progress.weeks.every((week) => week.value === 0 && week.sets === 0)).toBe(true);
  });

  it("ignores sessions with an invalid date", () => {
    const broken = { ...session(at(9, 22), [["squat", [weighted(100, 5)]]]), startedAt: "not a date" };
    const progress = exerciseProgress([broken], "squat", eightWeeks);
    expect(progress.metric).toBeNull();
    expect(trainedExercises([broken])).toEqual([]);
  });
});

describe("trainedExercises", () => {
  it("lists the exercises with a usable completed set of a finished session, most recent first", () => {
    const squatBefore = { id: "squat", name: "Squat (ancien)", nameEn: "Squat (old)", sets: [weighted(100, 5)] };
    const squatLatest = { id: "squat", name: "Squat", nameEn: "Squat", sets: [weighted(105, 5)] };
    const sessions: ProgressSessionLike[] = [
      { id: "a", startedAt: at(9, 22), endedAt: at(9, 22, 19), exercises: [squatLatest] },
      { ...session(at(9, 20), [["push-ups", [repsOnly(20)]]]) },
      { id: "b", startedAt: at(9, 10), endedAt: at(9, 10, 19), exercises: [squatBefore] },
      session(at(9, 23), [["deadlift", [weighted(140, 3)]]], false), // not finished
      session(at(9, 21), [["plank", [{ ...timed(60), completed: false }]]]), // nothing completed
      session(at(9, 21), [["bench", [{ types: ["REPS", "WEIGHT"], valuesInt: [], completed: true }]]]), // no value
    ];

    const list = trainedExercises(sessions);

    expect(list.map((item) => item.id)).toEqual(["squat", "push-ups"]);
    expect(list[0]).toMatchObject({ lastTrainedAt: at(9, 22), sessionCount: 2, metric: "weight" });
    expect(list[0].exercise).toBe(squatLatest);
    expect(list[1]).toMatchObject({ sessionCount: 1, metric: "reps" });
  });

  it("returns nothing without sessions", () => {
    expect(trainedExercises([])).toEqual([]);
  });
});
