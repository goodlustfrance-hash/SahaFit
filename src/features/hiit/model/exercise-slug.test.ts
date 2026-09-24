import path from "path";
import fs from "fs";

import { describe, expect, it } from "vitest";

import { exerciseSlugEn } from "./exercise-slug";

import { exerciseSlugEn as serverExerciseSlugEn } from "@/features/program-generator/model/save-program";

describe("exerciseSlugEn (pure copy)", () => {
  it("gives the keys written by the import script for tricky dataset ids", () => {
    // Keys read in the database (SELECT only): strict slugify drops the underscores but keeps the hyphens
    expect(exerciseSlugEn("One-Arm_Kettlebell_Swings")).toBe("fedb-one-armkettlebellswings");
    expect(exerciseSlugEn("Plyo_Push-up")).toBe("fedb-plyopush-up");
    expect(exerciseSlugEn("Incline_Push-Up")).toBe("fedb-inclinepush-up");
    expect(exerciseSlugEn("Mountain_Climbers")).toBe("fedb-mountainclimbers");
    expect(exerciseSlugEn("Kettlebell_Sumo_High_Pull")).toBe("fedb-kettlebellsumohighpull");
    expect(exerciseSlugEn("Bodyweight_Walking_Lunge")).toBe("fedb-bodyweightwalkinglunge");
  });

  it("keeps SahaFit drill slugs as they are", () => {
    expect(exerciseSlugEn("sf-burpee")).toBe("sf-burpee");
    expect(exerciseSlugEn("sf-kettlebell-swing")).toBe("sf-kettlebell-swing");
  });

  it("matches the server helper on every id of the open dataset", () => {
    const file = path.join(process.cwd(), "data", "free-exercise-db", "exercises.json");
    const ids = (JSON.parse(fs.readFileSync(file, "utf8")) as Array<{ id: string }>).map((e) => e.id);
    expect(ids.length).toBeGreaterThan(800);
    const different = ids.filter((id) => exerciseSlugEn(id) !== serverExerciseSlugEn(id));
    expect(different).toEqual([]);
  });
});
