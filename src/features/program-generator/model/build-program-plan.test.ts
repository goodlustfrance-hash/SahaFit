import path from "path";
import fs from "fs";

import { describe, expect, it } from "vitest";

import { allExerciseRefs, SESSION_TEMPLATES, WEEKLY_PLANS } from "./generator-templates";
import { buildProgramPlan, exerciseCountFor, type GeneratorInput } from "./build-program-plan";

const base: GeneratorInput = {
  discipline: "boxing",
  level: "intermediate",
  goal: "stay_fit",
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
    const plan = buildProgramPlan({ ...base, discipline: "fitness", equipment: "gym", goal: "build_muscle" });
    const work = (weekIndex: number) =>
      plan[weekIndex].sessions[0].exercises.reduce((sum, e) => sum + e.sets.reduce((s, set) => s + (set.valuesInt[0] ?? 0), 0), 0);
    expect(work(3)).toBeGreaterThan(work(0));
  });

  it("gives heavier, shorter sets for strength than for endurance", () => {
    const firstSet = (goal: GeneratorInput["goal"]) =>
      buildProgramPlan({ ...base, discipline: "fitness", equipment: "gym", goal })[0].sessions[0].exercises.find((e) => e.scheme === "main")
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
});
