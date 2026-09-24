import { describe, expect, it } from "vitest";

import { buildWorkoutSession } from "./workout-session";
import { summarizeRun } from "./summary";
import { defaultSettings, sanitizeSettings } from "./settings";
import { finishRun, rateRun, seekRun, startRun, tickRun } from "./session";
import { compilePlan } from "./plan";

import type { CompiledPlan, HiitCatalogEntry, HiitRun, HiitSettings } from "./types";

const T0 = Date.UTC(2026, 8, 24, 7, 0, 0);
const at = (ms: number) => T0 + ms;
const settingsOf = (patch: Partial<HiitSettings>) => sanitizeSettings({ ...defaultSettings(), ...patch });

const CATALOG: Record<string, HiitCatalogEntry> = {
  squat: { exerciseId: "ex-squat", nameFr: "Squat", nameEn: "Squat" },
  pushup: { exerciseId: "ex-pushup", nameFr: "Pompes", nameEn: "Push-ups" },
  step_jack: { exerciseId: null, nameFr: "Step jacks", nameEn: "Step jacks" },
  sumo_squat: { exerciseId: "ex-squat", nameFr: "Squat sumo", nameEn: "Sumo squat" },
};

function build(run: HiitRun, plan: CompiledPlan, now: number) {
  return buildWorkoutSession(run, plan, summarizeRun(run, plan, now), now);
}

describe("buildWorkoutSession", () => {
  it("saves a finished Tabata as one TIME set per work interval", () => {
    const settings = settingsOf({ exerciseMode: "alternate", moves: ["squat", "pushup"] });
    const plan = compilePlan(settings);
    const run = tickRun(startRun(settings, CATALOG, T0, "hiit-abc"), plan, at(240_400));
    const session = build(run, plan, at(240_400))!;
    expect(session).toMatchObject({
      id: "hiit-abc",
      userId: "local",
      status: "completed",
      startedAt: new Date(T0).toISOString(),
      endedAt: new Date(at(240_000)).toISOString(),
      // Active time: 240 s − 10 s of prepare
      duration: 230,
      muscles: [],
    });
    // Always present: null (not a missing field) is what clears a feeling stored on the server
    expect(session).toHaveProperty("rating", null);
    expect(session.exercises.map((exercise) => [exercise.id, exercise.order, exercise.name, exercise.nameEn])).toEqual([
      ["ex-squat", 0, "Squat", "Squat"],
      ["ex-pushup", 1, "Pompes", "Push-ups"],
    ]);
    expect(session.exercises[0].attributes).toEqual([]);
    expect(session.exercises[0].sets).toEqual(
      Array.from({ length: 4 }, (_, k) => ({
        id: `ex-squat-set-${k}`,
        setIndex: k,
        types: ["TIME"],
        valuesInt: [0],
        valuesSec: [20],
        units: [],
        completed: true,
      })),
    );
    expect(session.exercises[1].sets).toHaveLength(4);
  });

  it("writes minutes in valuesInt and seconds in valuesSec", () => {
    const settings = settingsOf({ format: "hiit", workS: 90, restS: 30, rounds: 2, prepareS: 0, moves: ["squat"] });
    const plan = compilePlan(settings);
    const run = tickRun(startRun(settings, CATALOG, T0, "hiit-1"), plan, at(plan.totalMs));
    const sets = build(run, plan, at(plan.totalMs))!.exercises[0].sets;
    expect(sets.map((set) => [set.valuesInt, set.valuesSec, set.completed])).toEqual([
      [[1], [30], true],
      [[1], [30], true],
    ]);
  });

  it("saves a partial interval with the time really done, not completed, rounded to the second", () => {
    const settings = settingsOf({ format: "hiit", workS: 60, restS: 30, rounds: 3, prepareS: 0, moves: ["squat"] });
    const plan = compilePlan(settings);
    // Work 1 in full, then 59.6 s of work 2
    const run = finishRun(startRun(settings, CATALOG, T0, "hiit-1"), plan, at(90_000 + 59_600));
    const sets = build(run, plan, at(149_600))!.exercises[0].sets;
    expect(sets.map((set) => [set.valuesInt, set.valuesSec, set.completed])).toEqual([
      [[1], [0], true],
      [[1], [0], false],
    ]);
  });

  it("never sends a move without an exercise id, and merges moves backed by the same exercise", () => {
    const settings = settingsOf({ format: "hiit", exerciseMode: "circuit", rounds: 6, prepareS: 0, moves: ["step_jack", "squat", "sumo_squat"] });
    const plan = compilePlan(settings);
    const run = tickRun(startRun(settings, CATALOG, T0, "hiit-1"), plan, at(plan.totalMs));
    const session = build(run, plan, at(plan.totalMs))!;
    expect(session.exercises.map((exercise) => exercise.id)).toEqual(["ex-squat"]);
    const sets = session.exercises[0].sets;
    expect(sets).toHaveLength(4);
    expect(sets.map((set) => set.setIndex)).toEqual([0, 1, 2, 3]);
    expect(new Set(sets.map((set) => set.id)).size).toBe(4);
  });

  it("keeps the session (duration, no exercises) when no move has an exercise id", () => {
    const settings = settingsOf({ moves: ["step_jack"] });
    const plan = compilePlan(settings);
    const run = tickRun(startRun(settings, CATALOG, T0, "hiit-1"), plan, at(240_000));
    const session = build(run, plan, at(240_000))!;
    expect(session.exercises).toEqual([]);
    expect(session.duration).toBe(230);
    // A move missing from the catalog is not sent either
    const unknown = tickRun(startRun(settingsOf({ moves: ["ghost"] }), CATALOG, T0, "hiit-2"), plan, at(240_000));
    expect(build(unknown, plan, at(240_000))!.exercises).toEqual([]);
  });

  it("drops work passes shorter than 1 s", () => {
    const settings = settingsOf({ moves: ["squat"] });
    const plan = compilePlan(settings);
    let run = startRun(settings, CATALOG, T0, "hiit-1");
    // 0.6 s of work 1, "next" to rest 1, then finish after 5 s of rest: 0.6 s of effort in total
    run = seekRun(run, plan, at(10_600), 30_000);
    run = finishRun(run, plan, at(15_600));
    expect(build(run, plan, at(15_600))).toBeNull();
    // With a full work 2 after it, only the full one is a set
    run = startRun(settings, CATALOG, T0, "hiit-1");
    run = seekRun(run, plan, at(10_600), 30_000);
    run = finishRun(run, plan, at(10_600 + 30_000));
    const sets = build(run, plan, at(40_600))!.exercises[0].sets;
    expect(sets.map((set) => [set.valuesSec, set.completed])).toEqual([[[20], true]]);
  });

  it("returns null when the effort is below 1 s (stopped during the prepare)", () => {
    const settings = settingsOf({ moves: ["squat"] });
    const plan = compilePlan(settings);
    expect(build(finishRun(startRun(settings, CATALOG, T0, "hiit-1"), plan, at(9_000)), plan, at(9_000))).toBeNull();
    expect(build(finishRun(startRun(settings, CATALOG, T0, "hiit-1"), plan, at(10_900)), plan, at(10_900))).toBeNull();
    expect(build(finishRun(startRun(settings, CATALOG, T0, "hiit-1"), plan, at(11_000)), plan, at(11_000))).not.toBeNull();
  });

  it("carries the feeling as rating", () => {
    const settings = settingsOf({ moves: ["squat"] });
    const plan = compilePlan(settings);
    const run = rateRun(tickRun(startRun(settings, CATALOG, T0, "hiit-1"), plan, at(240_000)), 4);
    expect(build(run, plan, at(240_000))!.rating).toBe(4);
    // A cleared feeling is sent as null, so the server update clears it too (undefined would leave the old value)
    const cleared = build(rateRun(run, null), plan, at(240_000))!;
    expect(cleared).toHaveProperty("rating", null);
    expect(JSON.parse(JSON.stringify(cleared)).rating).toBeNull();
  });

  it("returns null for unusable times instead of throwing", () => {
    const settings = settingsOf({ moves: ["squat"] });
    const plan = compilePlan(settings);
    const run = tickRun(startRun(settings, CATALOG, T0, "hiit-1"), plan, at(240_000));
    const summary = summarizeRun(run, plan, at(240_000));
    expect(buildWorkoutSession({ ...run, startedAt: Number.NaN }, plan, summary, at(240_000))).toBeNull();
    expect(buildWorkoutSession({ ...run, endedAt: 1e20 }, plan, summary, at(240_000))).toBeNull();
    expect(buildWorkoutSession(run, plan, { ...summary, effortMs: Number.NaN }, at(240_000))).toBeNull();
  });
});
