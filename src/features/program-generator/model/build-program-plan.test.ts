import path from "path";
import fs from "fs";

import { describe, expect, it } from "vitest";

import { allExerciseRefs, drillRefsForDiscipline, SESSION_TEMPLATES, WEEKLY_PLANS } from "./generator-templates";
import { buildProgramPlan, exerciseCountFor, type GeneratorInput } from "./build-program-plan";

const base: GeneratorInput = {
  discipline: "boxing",
  level: "intermediate",
  goals: ["stay_fit"],
  sessionsPerWeek: 3,
  sessionMinutes: 45,
  weeks: 4,
  equipment: "home",
};

describe("program generator content", () => {
  it("only references exercises of the open dataset or SahaFit drills", () => {
    const file = path.join(process.cwd(), "data", "free-exercise-db", "exercises.json");
    const ids = new Set((JSON.parse(fs.readFileSync(file, "utf8")) as Array<{ id: string }>).map((e) => e.id));
    const unknown = allExerciseRefs().filter((ref) => !ref.startsWith("sf-") && !ids.has(ref));
    expect(unknown).toEqual([]);
  });

  it("lists the drills of a combat discipline without the suspension-strap exercises", () => {
    for (const discipline of ["boxing", "muay_thai", "mma", "grappling"] as const) {
      const refs = drillRefsForDiscipline(discipline);
      expect(refs.length).toBeGreaterThan(10);
      expect(refs.filter((ref) => ref.startsWith("sf-trx-") || ref.startsWith("sf-pilates-"))).toEqual([]);
    }
  });

    it("has a template for every session of every weekly plan", () => {
    for (const kinds of Object.values(WEEKLY_PLANS)) {
      expect(kinds).toHaveLength(6);
      for (const kind of kinds) expect(SESSION_TEMPLATES[kind].length).toBeGreaterThanOrEqual(9);
    }
  });
});

describe("buildProgramPlan", () => {
  it("builds the requested weeks, sessions and exercises", () => {
    const plan = buildProgramPlan(base);
    expect(plan).toHaveLength(4);
    for (const week of plan) {
      expect(week.sessions).toHaveLength(3);
      for (const session of week.sessions) {
        // main block plus 3 warm-up and 3 cool-down exercises
        expect(session.exercises).toHaveLength(exerciseCountFor(45) + 6);
        expect(new Set(session.exercises.map((e) => e.ref)).size).toBe(session.exercises.length);
        for (const exercise of session.exercises) expect(exercise.sets.length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("never uses equipment above the chosen tier", () => {
    const plan = buildProgramPlan({ ...base, discipline: "fitness", equipment: "bodyweight", sessionsPerWeek: 6, sessionMinutes: 90 });
    const refs = new Set(plan.flatMap((week) => week.sessions.flatMap((session) => session.exercises.map((e) => e.ref))));
    for (const loaded of ["Barbell_Squat", "Goblet_Squat", "Dumbbell_Bench_Press", "Wide-Grip_Lat_Pulldown", "sf-heavy-bag-punches"]) {
      expect(refs.has(loaded)).toBe(false);
    }
    expect(refs.has("Bodyweight_Squat")).toBe(true);
  });

  it("increases the workload from week 1 to week 4", () => {
    const plan = buildProgramPlan({ ...base, discipline: "fitness", equipment: "gym", goals: ["build_muscle"] });
    const work = (weekIndex: number) =>
      plan[weekIndex].sessions[0].exercises.reduce((sum, e) => sum + e.sets.reduce((s, set) => s + (set.valuesInt[0] ?? 0), 0), 0);
    expect(work(3)).toBeGreaterThan(work(0));
  });

  it("gives heavier, shorter sets for strength than for endurance", () => {
    const firstSet = (...goals: GeneratorInput["goals"]) =>
      buildProgramPlan({ ...base, discipline: "fitness", equipment: "gym", goals })[0].sessions[0].exercises.find((e) => e.scheme === "main")
        ?.sets[0].valuesInt[0] ?? 0;
    expect(firstSet("get_stronger")).toBeLessThan(firstSet("improve_endurance"));
  });

  it("writes rounds as minutes and seconds", () => {
    // skip the warm-up rounds (1 set) and take the first real round drill
    const rounds = buildProgramPlan(base)[0].sessions[0].exercises.find((e) => e.scheme === "round" && e.sets.length > 1);
    expect(rounds?.sets[0]).toMatchObject({ types: ["TIME"], valuesInt: [2], valuesSec: [30] });
  });

  it("skips exercises that are missing from the database", () => {
    const plan = buildProgramPlan(base, (ref) => !ref.startsWith("sf-"));
    const refs = plan.flatMap((week) => week.sessions.flatMap((session) => session.exercises.map((e) => e.ref)));
    expect(refs.some((ref) => ref.startsWith("sf-"))).toBe(false);
    expect(refs.length).toBeGreaterThan(0);
  });

  it("blends several goals halfway, and one goal keeps its own dose", () => {
    const reps = (...goals: GeneratorInput["goals"]) =>
      buildProgramPlan({ ...base, discipline: "fitness", equipment: "gym", goals })[0].sessions[0].exercises.find((e) => e.scheme === "main")
        ?.sets[0].valuesInt[0] ?? 0;
    const blended = reps("get_stronger", "improve_endurance");
    expect(blended).toBeGreaterThan(reps("get_stronger"));
    expect(blended).toBeLessThan(reps("improve_endurance"));
    expect(reps("get_stronger", "get_stronger")).toBe(reps("get_stronger"));
  });

  it("marks the warm-up, the work of the day and the cool-down", () => {
    const blocks = buildProgramPlan(base)[0].sessions[0].exercises.map((e) => e.block);
    expect(blocks.slice(0, 3)).toEqual(["warmup", "warmup", "warmup"]);
    expect(blocks.slice(-3)).toEqual(["cooldown", "cooldown", "cooldown"]);
    expect(blocks.slice(3, -3).every((block) => block === "main")).toBe(true);
  });

  it("adds a finisher for the goals that have one, taking turns between them", () => {
    const main = (input: Partial<GeneratorInput>, session = 0) =>
      buildProgramPlan({ ...base, ...input })[0].sessions[session].exercises.filter((e) => e.block === "main").map((e) => e.ref);
    const plain = main({ goals: ["stay_fit"] });
    const weightLoss = main({ goals: ["lose_weight"] });
    expect(weightLoss).toHaveLength(plain.length + 1);
    expect(weightLoss.slice(0, -1)).toEqual(plain);
    // Two goals: one session ends on the weight-loss finisher, the next on the competition one
    const finishers = [0, 1].map((session) => main({ goals: ["lose_weight", "competition"] }, session).at(-1));
    expect(finishers[0]).not.toBe(finishers[1]);
    // Short sessions keep their time for the main work
    expect(main({ goals: ["lose_weight"], sessionMinutes: 20 })).toHaveLength(exerciseCountFor(20));
  });
});
