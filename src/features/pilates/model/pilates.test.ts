import path from "path";
import fs from "fs";

import { describe, expect, it } from "vitest";

import { ALL_DRILLS } from "../../../../scripts/technique-drills";
import { PILATES_DRILLS } from "../../../../scripts/pilates-drills";
import { PILATES_PROGRAMS } from "./pilates-programs";
import { PILATES_MOVES, pilatesMovesByLevel } from "./pilates-moves";

import type { Pattern } from "@/features/program-generator/model/generator-templates";

import { COOL_DOWN, PATTERNS, SESSION_TEMPLATES, WARM_UP, WEEKLY_PLANS } from "@/features/program-generator/model/generator-templates";
import {
  buildProgramPlan,
  equipmentFor,
  exerciseCountFor,
  generatorInputSchema,
  type GeneratorInput,
} from "@/features/program-generator/model/build-program-plan";

const levelOf = new Map(PILATES_MOVES.map((move) => [move.slug as string, move.level]));
const pilatesOptions = (Object.values(PATTERNS) as Pattern[]).flatMap((pattern) => pattern.options).filter((o) => o.ref.startsWith("sf-pilates-"));

const base: GeneratorInput = {
  discipline: "pilates",
  level: "beginner",
  goals: ["stay_fit"],
  sessionsPerWeek: 6,
  sessionMinutes: 90,
  weeks: 4,
  equipment: "bodyweight",
};
const refsOf = (input: GeneratorInput) =>
  new Set(buildProgramPlan(input).flatMap((week) => week.sessions.flatMap((session) => session.exercises.map((exercise) => exercise.ref))));

describe("Pilates moves", () => {
  it("have one definition each, matching their level list", () => {
    const slugs = PILATES_DRILLS.map((drill) => drill.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect([...slugs].sort()).toEqual(PILATES_MOVES.map((move) => move.slug).sort());
    // Part of the drills seeded with the programs, without taking a slug of another drill
    const all = ALL_DRILLS.map((drill) => drill.slug);
    expect(new Set(all).size).toBe(all.length);
    for (const slug of slugs) expect(all).toContain(slug);
  });

  it("are written in French and English, with a picture of their position", () => {
    for (const drill of PILATES_DRILLS) {
      expect(drill.slug).toMatch(/^sf-pilates-[a-z0-9-]+$/);
      expect(drill.name.trim()).not.toBe("");
      expect(drill.nameEn.trim()).not.toBe("");
      expect(drill.steps.length).toBeGreaterThanOrEqual(3);
      expect(drill.steps.length).toBeLessThanOrEqual(5);
      expect(drill.stepsEn).toHaveLength(drill.steps.length);
      for (const step of [...drill.steps, ...drill.stepsEn]) expect(step.length).toBeGreaterThan(10);
      expect(drill.muscles.length).toBeGreaterThan(0);
      expect(["STABILIZATION", "STRETCHING"]).toContain(drill.type);
      expect(drill.equipment).toBe("BODY_ONLY");
      expect(drill.image).toBe(`https://saha-fit.com/images/pilates/moves/${drill.slug}.webp`);
      expect(fs.existsSync(path.join(process.cwd(), "public", "images", "pilates", "moves", `${drill.slug}.webp`))).toBe(true);
    }
  });

  it("only have videos of a valid id, for a Pilates move", () => {
    const videos = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "free-exercise-db", "videos.json"), "utf8")) as Record<string, string>;
    const rejected = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "free-exercise-db", "videos-rejected.json"), "utf8")) as Record<string, string>;
    const pilates = Object.entries(videos).filter(([key]) => key.startsWith("sf-pilates-"));
    expect(pilates.length).toBeGreaterThan(0);
    for (const [slug, id] of pilates) {
      expect(levelOf.has(slug)).toBe(true);
      expect(id).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(rejected[id]).toBeUndefined();
    }
  });

  it("are grouped by level in teaching order", () => {
    const groups = pilatesMovesByLevel();
    expect(groups.map(([level]) => level)).toEqual(["beginner", "intermediate", "advanced"]);
    expect(groups.flatMap(([, moves]) => moves)).toHaveLength(PILATES_MOVES.length);
    for (const [, moves] of groups) expect(moves.length).toBeGreaterThan(0);
  });
});

describe("Pilates in the program generator", () => {
  it("gives a move only to the levels it is taught at", () => {
    for (const option of pilatesOptions) {
      const level = levelOf.get(option.ref);
      expect({ ref: option.ref, known: level !== undefined }).toEqual({ ref: option.ref, known: true });
      expect({ ref: option.ref, minLevel: option.minLevel ?? "beginner" }).toEqual({ ref: option.ref, minLevel: level });
    }
  });

  it("has a full week of mat sessions, with its own warm-up and cool-down", () => {
    expect(WEEKLY_PLANS.pilates).toHaveLength(6);
    for (const kind of WEEKLY_PLANS.pilates) expect(SESSION_TEMPLATES[kind].length).toBeGreaterThanOrEqual(9);
    expect(WARM_UP.pilates.length).toBeGreaterThan(0);
    expect(COOL_DOWN.pilates.length).toBeGreaterThan(0);
  });

  it("builds sessions without equipment, jumps or finishers, warm-up and cool-down included", () => {
    for (const goals of [["lose_weight"], ["competition", "get_stronger"], ["improve_endurance"]] as GeneratorInput["goals"][]) {
      const plan = buildProgramPlan({ ...base, goals, level: "advanced" });
      for (const session of plan.flatMap((week) => week.sessions)) {
        expect(session.exercises[0].block).toBe("warmup");
        expect(session.exercises.at(-1)?.block).toBe("cooldown");
        for (const exercise of session.exercises) {
          expect(["sf-burpee", "Mountain_Climbers", "Star_Jump", "sf-sprawl", "Battling_Ropes", "sf-high-knees", "Spider_Crawl", "Farmers_Walk"]).not.toContain(
            exercise.ref,
          );
          // Repetitions or seconds only: nothing to load
          for (const set of exercise.sets) expect(set.types).not.toContain("WEIGHT");
        }
      }
    }
  });

  it("keeps the harder versions for the levels that have them", () => {
    const beginner = refsOf(base);
    const intermediate = refsOf({ ...base, level: "intermediate" });
    const advanced = refsOf({ ...base, level: "advanced" });
    for (const ref of beginner) if (levelOf.has(ref)) expect({ ref, level: levelOf.get(ref) }).toEqual({ ref, level: "beginner" });
    for (const ref of intermediate) if (levelOf.has(ref)) expect({ ref, advanced: levelOf.get(ref) === "advanced" }).toEqual({ ref, advanced: false });
    expect(beginner.has("sf-pilates-half-roll-back")).toBe(true);
    expect(beginner.has("sf-pilates-roll-up")).toBe(false);
    expect(intermediate.has("sf-pilates-roll-up")).toBe(true);
    expect(advanced.has("sf-pilates-teaser")).toBe(true);
    expect(intermediate.has("sf-pilates-teaser")).toBe(false);
  });

  it("fills every session up to an hour, at every level", () => {
    for (const level of ["beginner", "intermediate", "advanced"] as const) {
      for (const sessionMinutes of [20, 30, 45, 60]) {
        for (const session of buildProgramPlan({ ...base, level, sessionMinutes, weeks: 2 }).flatMap((week) => week.sessions)) {
          const main = session.exercises.filter((exercise) => exercise.block === "main").length;
          expect({ level, sessionMinutes, kind: session.kind, main }).toEqual({ level, sessionMinutes, kind: session.kind, main: exerciseCountFor(sessionMinutes) });
        }
      }
    }
  });

  it("ignores the equipment chosen: Pilates is done on a mat", () => {
    expect(equipmentFor({ discipline: "pilates", equipment: "gym" })).toBe("bodyweight");
    expect(equipmentFor({ discipline: "boxing", equipment: "gym" })).toBe("gym");
    expect(buildProgramPlan({ ...base, equipment: "gym" })).toEqual(buildProgramPlan(base));
  });

  it("has valid catalogue programs, one per level", () => {
    expect(PILATES_PROGRAMS.map((program) => program.level)).toEqual(["beginner", "intermediate", "advanced"]);
    for (const { slug, ...input } of PILATES_PROGRAMS) {
      expect(slug).toMatch(/^pilates-[a-z-]+$/);
      expect(generatorInputSchema.safeParse(input).success).toBe(true);
      expect(input.discipline).toBe("pilates");
    }
  });
});
