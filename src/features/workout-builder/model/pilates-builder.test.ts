import path from "path";
import fs from "fs";

import { describe, expect, it } from "vitest";
import { ExerciseAttributeValueEnum as V } from "@prisma/client";

import { getExercisesSchema } from "../schema/get-exercises.schema";
import { PILATES_DRILLS } from "../../../../scripts/pilates-drills";
import {
  BODY_MAP_MUSCLES,
  PILATES_WORKOUT_HREF,
  PILATES_ZONES,
  PILATES_ZONE_PICTURES,
  inTeachingOrder,
  isPilatesWorkout,
  musclesKeptFor,
  pilatesLevelOf,
  pilatesSlugsUpTo,
} from "./pilates-builder";
import { builderScope } from "./builder-scope";

import { PILATES_LEVELS, PILATES_MOVES } from "@/features/pilates/model/pilates-moves";
import { DAILY_CHALLENGES } from "@/features/home/lib/daily-challenge";
import { AI_MODULES } from "@/features/ai-coach/model/modules";

describe("Pilates mode of the workout builder", () => {
  it("gives each level its moves and the easier ones, in teaching order", () => {
    expect(pilatesSlugsUpTo("beginner")).toEqual(PILATES_MOVES.filter((move) => move.level === "beginner").map((move) => move.slug));
    expect(pilatesSlugsUpTo("intermediate")).toEqual(PILATES_MOVES.filter((move) => move.level !== "advanced").map((move) => move.slug));
    expect(pilatesSlugsUpTo("advanced")).toEqual(PILATES_MOVES.map((move) => move.slug));
    expect(pilatesSlugsUpTo("beginner")).not.toContain("sf-pilates-teaser");
  });

  it("offers only zones that several moves work from the beginner level up", () => {
    for (const level of PILATES_LEVELS) {
      const slugs = new Set(pilatesSlugsUpTo(level));
      for (const zone of PILATES_ZONES) {
        const moves = PILATES_DRILLS.filter((drill) => slugs.has(drill.slug) && drill.muscles.includes(zone));
        expect({ level, zone, enough: moves.length >= 3 }).toEqual({ level, zone, enough: true });
      }
    }
  });

  it("shows an existing drawing for each zone", () => {
    for (const zone of PILATES_ZONES) {
      expect(fs.existsSync(path.join(process.cwd(), "public", PILATES_ZONE_PICTURES[zone]))).toBe(true);
    }
  });

  it("orders a Pilates workout like a class, other exercises last", () => {
    const shuffled = [{ slugEn: "sf-pilates-teaser" }, { slugEn: "pushups" }, { slugEn: "sf-pilates-hundred" }, { slugEn: "sf-pilates-breathing" }];
    expect(inTeachingOrder(shuffled).map((exercise) => exercise.slugEn)).toEqual([
      "sf-pilates-breathing",
      "sf-pilates-hundred",
      "sf-pilates-teaser",
      "pushups",
    ]);
  });

  it("recognises a finished Pilates workout and the level it needs", () => {
    expect(isPilatesWorkout([{ slugEn: "sf-pilates-hundred" }, { slugEn: "sf-pilates-swan" }])).toBe(true);
    expect(isPilatesWorkout([{ slugEn: "sf-pilates-hundred" }, { slugEn: "pushups" }])).toBe(false);
    expect(isPilatesWorkout([{ slugEn: null }])).toBe(false);
    expect(isPilatesWorkout([])).toBe(false);
    expect(pilatesLevelOf(["sf-pilates-hundred", "sf-pilates-roll-up"])).toBe("intermediate");
    expect(pilatesLevelOf(["sf-pilates-hundred", "sf-pilates-seal"])).toBe("advanced");
    expect(pilatesLevelOf([])).toBe("beginner");
  });

  it("keeps the muscles that exist in the mode the member switches to", () => {
    expect(musclesKeptFor("pilates", [V.BICEPS, V.ABDOMINALS, V.GLUTES])).toEqual([V.ABDOMINALS, V.GLUTES]);
    expect(musclesKeptFor(null, [V.HIP_FLEXOR, V.BACK])).toEqual([V.BACK]);
    expect(BODY_MAP_MUSCLES).not.toContain(V.HIP_FLEXOR);
  });

  it("opens the same Pilates builder from the home challenge and the AI coach", () => {
    expect(PILATES_WORKOUT_HREF).toBe("/seance?discipline=pilates");
    expect(AI_MODULES.pilates_workout.path).toBe(PILATES_WORKOUT_HREF);
    expect(DAILY_CHALLENGES.find((challenge) => challenge.key === "pilates")?.href).toBe(PILATES_WORKOUT_HREF);
  });
});

describe("exercises the builder may give", () => {
  it("needs equipment, unless the workout is Pilates", () => {
    expect(getExercisesSchema.safeParse({ muscles: [V.ABDOMINALS] }).success).toBe(false);
    expect(getExercisesSchema.safeParse({ muscles: [V.ABDOMINALS], discipline: "pilates" }).success).toBe(true);
    expect(getExercisesSchema.safeParse({ muscles: [V.ABDOMINALS], equipment: [V.DUMBBELL], discipline: null }).success).toBe(true);
    expect(getExercisesSchema.safeParse({ muscles: [V.ABDOMINALS], discipline: "yoga" }).success).toBe(false);
    expect(getExercisesSchema.safeParse({ muscles: [V.ABDOMINALS], discipline: "pilates", pilatesLevel: "expert" }).success).toBe(false);
  });

  it("limits a Pilates workout to the moves of the level, stretches of the method included", () => {
    const scope = builderScope({ equipment: [], discipline: "pilates", pilatesLevel: "beginner" }, "equipment-id");
    expect(scope).toEqual([{ isCustom: false }, { slugEn: { in: pilatesSlugsUpTo("beginner") } }]);
    // Without a level, the beginner moves only
    expect(builderScope({ equipment: [], discipline: "pilates" }, "equipment-id")).toEqual(scope);
  });

  it("keeps the usual rules with equipment: the chosen equipment, no stretches, no coach exercises", () => {
    const scope = builderScope({ equipment: [V.DUMBBELL] }, "equipment-id");
    expect(scope).toContainEqual({ isCustom: false });
    expect(JSON.stringify(scope)).toContain("\"in\":[\"DUMBBELL\"]");
    expect(JSON.stringify(scope)).toContain("STRETCHING");
    expect(JSON.stringify(scope)).not.toContain("sf-pilates");
  });
});
