import path from "path";
import fs from "fs";

import { describe, expect, it } from "vitest";

import { hiitMovesFr } from "../i18n/hiit-moves.fr";
import { hiitMovesEn } from "../i18n/hiit-moves.en";
import { ALL_DRILLS } from "../../../../scripts/technique-drills";
import { HIIT_DRILLS } from "../../../../scripts/hiit-drills";
import { allHiitRefs, getHiitMove, HIIT_MET_BY_MOVE, HIIT_MOVE_KEYS, HIIT_MOVES, hiitMoveSlugEn, isHiitMoveKey } from "./hiit-moves";
import { eligibleMoves } from "./circuit";

const LEVELS = ["beginner", "intermediate", "advanced"];

describe("HIIT move catalog", () => {
  it("has about thirty moves with unique snake_case keys", () => {
    expect(HIIT_MOVES.length).toBeGreaterThanOrEqual(25);
    expect(new Set(HIIT_MOVE_KEYS).size).toBe(HIIT_MOVES.length);
    for (const key of HIIT_MOVE_KEYS) expect(key).toMatch(/^[a-z][a-z0-9_]*$/);
  });

  it("only references exercises of the open dataset (by id)", () => {
    const file = path.join(process.cwd(), "data", "free-exercise-db", "exercises.json");
    const ids = new Set((JSON.parse(fs.readFileSync(file, "utf8")) as Array<{ id: string }>).map((e) => e.id));
    const unknown = allHiitRefs().filter((ref) => !ref.startsWith("sf-") && !ids.has(ref));
    expect(unknown).toEqual([]);
  });

  it("only references SahaFit drills that are defined in the drill lists", () => {
    const defined = new Set([...ALL_DRILLS, ...HIIT_DRILLS].map((drill) => drill.slug));
    const missing = allHiitRefs().filter((ref) => ref.startsWith("sf-") && !defined.has(ref));
    expect(missing).toEqual([]);
  });

  it("uses every HIIT drill, each defined once and never over a combat drill", () => {
    const slugs = HIIT_DRILLS.map((drill) => drill.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs.filter((slug) => ALL_DRILLS.some((drill) => drill.slug === slug))).toEqual([]);
    expect(slugs.filter((slug) => !allHiitRefs().includes(slug))).toEqual([]);
  });

  it("gives every HIIT drill French and English names and 3 to 5 steps in both languages", () => {
    for (const drill of HIIT_DRILLS) {
      expect(drill.slug).toMatch(/^sf-[a-z0-9-]+$/);
      expect(drill.name.trim()).not.toBe("");
      expect(drill.nameEn.trim()).not.toBe("");
      expect(drill.steps.length).toBeGreaterThanOrEqual(3);
      expect(drill.steps.length).toBeLessThanOrEqual(5);
      expect(drill.stepsEn).toHaveLength(drill.steps.length);
      for (const step of [...drill.steps, ...drill.stepsEn]) expect(step.trim().length).toBeGreaterThan(10);
      expect(drill.muscles.length).toBeGreaterThan(0);
      expect(["CARDIO", "PLYOMETRICS", "STRENGTH"]).toContain(drill.type);
    }
  });

  it("has valid levels, equipment, impact, area and a traced MET for every move", () => {
    const valueByCode = new Map<string, number>();
    for (const move of HIIT_MOVES) {
      expect(move.levels.length).toBeGreaterThan(0);
      for (const level of move.levels) expect(LEVELS).toContain(level);
      expect(new Set(move.levels).size).toBe(move.levels.length);
      expect(["bodyweight", "rope", "kettlebell"]).toContain(move.equipment);
      expect(["low", "high"]).toContain(move.impact);
      expect(["lower", "upper", "core", "full"]).toContain(move.area);
      expect(Number.isFinite(move.met.value)).toBe(true);
      expect(move.met.value).toBeGreaterThan(1);
      expect(move.met.value).toBeLessThan(15);
      expect(move.met.code).toMatch(/^\d{5}$/);
      // One code, one value: a typo in a copied literal would show here
      if (valueByCode.has(move.met.code)) expect(move.met.value).toBe(valueByCode.get(move.met.code));
      valueByCode.set(move.met.code, move.met.value);
    }
  });

  it("uses the 2024 Adult Compendium values checked on pacompendium.com", () => {
    expect(getHiitMove("burpee")?.met).toEqual({ value: 11.0, code: "02214" });
    expect(getHiitMove("jumping_jack")?.met).toEqual({ value: 7.5, code: "02020" });
    expect(getHiitMove("squat")?.met).toEqual({ value: 6.5, code: "02057" });
    expect(getHiitMove("plank")?.met).toEqual({ value: 2.8, code: "02024" });
    expect(getHiitMove("step_jack")?.met).toEqual({ value: 7.0, code: "02210" });
    expect(getHiitMove("kb_swing")?.met).toEqual({ value: 9.8, code: "02058" });
    expect(getHiitMove("goblet_squat")?.met).toEqual({ value: 7.5, code: "02040" });
    expect(getHiitMove("jump_rope")?.met).toEqual({ value: 11.0, code: "02068" });
    expect(getHiitMove("shadow_boxing")?.met).toEqual({ value: 9.3, code: "15125" });
  });

  it("gives every high-impact move a low-impact bodyweight alternative open to the same levels", () => {
    for (const move of HIIT_MOVES) {
      if (move.impact === "low") {
        expect(move.lowImpactAlt).toBeUndefined();
        continue;
      }
      const alternative = getHiitMove(move.lowImpactAlt ?? "");
      expect(alternative, move.key).toBeDefined();
      expect(alternative?.impact).toBe("low");
      expect(alternative?.equipment).toBe("bodyweight");
      for (const level of move.levels) expect(alternative?.levels).toContain(level);
    }
  });

  it("treats mountain climbers as a jump (plyometric in the dataset): never proposed with no jumps", () => {
    const climber = getHiitMove("mountain_climber");
    expect(climber?.impact).toBe("high");
    expect(climber?.lowImpactAlt).toBe("knee_drive");
    // The "gentler" option never swaps a move for this one (it would also raise the MET: 7.5 → 11.0)
    expect(HIIT_MOVES.filter((move) => move.lowImpactAlt === "mountain_climber")).toEqual([]);
    expect(getHiitMove("plank_jack")?.lowImpactAlt).toBe("spider_crawl");
    for (const level of ["beginner", "intermediate", "advanced"] as const) {
      const keys = eligibleMoves({ level, equipment: [], lowImpact: true }).map((move) => move.key);
      expect(keys).not.toContain("mountain_climber");
    }
  });

  it("maps keys to references, database keys and MET values", () => {
    expect(isHiitMoveKey("burpee")).toBe(true);
    expect(isHiitMoveKey("unknown_move")).toBe(false);
    expect(isHiitMoveKey(42)).toBe(false);
    expect(isHiitMoveKey(null)).toBe(false);
    expect(getHiitMove("unknown_move")).toBeUndefined();
    expect(hiitMoveSlugEn("kb_one_arm_swing")).toBe("fedb-one-armkettlebellswings");
    expect(hiitMoveSlugEn("mountain_climber")).toBe("fedb-mountainclimbers");
    expect(hiitMoveSlugEn("burpee")).toBe("sf-burpee");
    expect(hiitMoveSlugEn("unknown_move")).toBeNull();
    expect(Object.keys(HIIT_MET_BY_MOVE).sort()).toEqual([...HIIT_MOVE_KEYS].sort());
    expect(HIIT_MET_BY_MOVE.burpee).toBe(11);
    expect(new Set(allHiitRefs()).size).toBe(allHiitRefs().length);
  });
});

describe("hiit.moves dictionaries (fr, en)", () => {
  const dictionaries = { fr: hiitMovesFr, en: hiitMovesEn } as Record<string, Record<string, { name: string; cue: string }>>;

  it.each(Object.keys(dictionaries))("%s has exactly the catalog keys", (locale) => {
    expect(Object.keys(dictionaries[locale]).sort()).toEqual([...HIIT_MOVE_KEYS].sort());
  });

  it.each(Object.keys(dictionaries))("%s has a name and one short cue per move", (locale) => {
    for (const [key, entry] of Object.entries(dictionaries[locale])) {
      expect(entry.name.trim(), key).not.toBe("");
      expect(entry.name).toBe(entry.name.trim());
      expect(entry.cue).toBe(entry.cue.trim());
      expect(entry.cue.length, `${locale}.${key}`).toBeGreaterThan(15);
      expect(entry.cue.length, `${locale}.${key}`).toBeLessThanOrEqual(72);
    }
  });

  it("speaks to the user with tu in French", () => {
    const all = Object.values(hiitMovesFr)
      .map((entry) => entry.cue)
      .join(" ");
    expect(all).not.toMatch(/\b(vous|votre|vos)\b/i);
  });
});
