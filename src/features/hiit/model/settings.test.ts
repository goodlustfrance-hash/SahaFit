import { describe, expect, it } from "vitest";

import {
  HIIT_PRESETS,
  LIMITS,
  MAX_MOVES,
  TABATA,
  applyPreset,
  defaultSettings,
  isStartable,
  matchingPreset,
  rangesFor,
  sanitizeSettings,
} from "./settings";

import type { HiitSettings } from "./types";

const hiit = (patch: Partial<HiitSettings> = {}): HiitSettings => sanitizeSettings({ ...defaultSettings(), format: "hiit", ...patch });

describe("defaultSettings", () => {
  it("is one Tabata block with a 10 s prepare and no moves yet", () => {
    const settings = defaultSettings();
    expect(settings).toMatchObject({
      v: 1,
      format: "tabata",
      workS: 20,
      restS: 10,
      rounds: 8,
      blocks: 1,
      blockRestS: 60,
      prepareS: 10,
      warmupS: 0,
      cooldownS: 0,
      level: "intermediate",
      equipment: [],
      lowImpact: false,
      exerciseMode: "single",
      moves: [],
      sound: true,
      voice: true,
      vibration: true,
    });
  });

  it("gives a beginner a 3 min warm-up, the other levels none", () => {
    expect(defaultSettings("beginner").warmupS).toBe(180);
    expect(defaultSettings("intermediate").warmupS).toBe(0);
    expect(defaultSettings("advanced").warmupS).toBe(0);
  });

  it("is already sanitized", () => {
    for (const level of ["beginner", "intermediate", "advanced"] as const) {
      expect(sanitizeSettings(defaultSettings(level))).toEqual(defaultSettings(level));
    }
  });
});

describe("sanitizeSettings", () => {
  it("never throws and turns garbage into the defaults", () => {
    for (const raw of [null, undefined, 42, "tabata", [], true, () => 1, { v: 99 }, Object.create(null)]) {
      expect(sanitizeSettings(raw)).toEqual(defaultSettings());
    }
  });

  it("forces the Tabata protocol and clamps its blocks and block rest", () => {
    const settings = sanitizeSettings({ format: "tabata", workS: 45, restS: 0, rounds: 20, blocks: 9, blockRestS: 10 });
    expect(settings).toMatchObject({ workS: 20, restS: 10, rounds: 8, blocks: 6, blockRestS: 30 });
    expect(sanitizeSettings({ format: "tabata", blocks: 0, blockRestS: 999 })).toMatchObject({ blocks: 1, blockRestS: 180 });
    expect(sanitizeSettings({ format: "tabata" }).blockRestS).toBe(TABATA.defaultBlockRestS);
  });

  it("clamps every HIIT number to its range as an integer", () => {
    expect(hiit({ workS: 5, restS: -3, rounds: 0, blocks: 0, blockRestS: -1 })).toMatchObject({
      workS: 10,
      restS: 0,
      rounds: 1,
      blocks: 1,
      blockRestS: 0,
    });
    expect(hiit({ workS: 1000, restS: 1000, rounds: 99, blocks: 99, blockRestS: 9999 })).toMatchObject({
      workS: 300,
      restS: 300,
      rounds: 50,
      blocks: 10,
      blockRestS: 600,
    });
    expect(hiit({ workS: 29.6, restS: 14.4, rounds: 7.5 })).toMatchObject({ workS: 30, restS: 14, rounds: 8 });
  });

  it("falls back to the classic preset for HIIT values that are not numbers", () => {
    const raw = { format: "hiit", workS: Number.NaN, restS: "20", rounds: Number.POSITIVE_INFINITY, blocks: null, blockRestS: {} };
    expect(sanitizeSettings(raw)).toMatchObject({ workS: 30, restS: 30, rounds: 10, blocks: 1, blockRestS: 60 });
  });

  it("keeps a rest and a block rest of 0 in HIIT", () => {
    expect(hiit({ restS: 0, blockRestS: 0 })).toMatchObject({ restS: 0, blockRestS: 0 });
  });

  it("snaps prepare, warm-up and cool-down to the offered options", () => {
    expect(sanitizeSettings({ prepareS: 7 }).prepareS).toBe(5);
    expect(sanitizeSettings({ prepareS: 8 }).prepareS).toBe(10);
    // Tie: the smaller option
    expect(sanitizeSettings({ prepareS: 7.5 }).prepareS).toBe(5);
    expect(sanitizeSettings({ prepareS: 60 }).prepareS).toBe(15);
    expect(sanitizeSettings({ prepareS: -4 }).prepareS).toBe(0);
    expect(sanitizeSettings({ prepareS: Number.NaN }).prepareS).toBe(10);
    expect(sanitizeSettings({ warmupS: 200 }).warmupS).toBe(180);
    expect(sanitizeSettings({ warmupS: 1000 }).warmupS).toBe(300);
    expect(sanitizeSettings({ cooldownS: 130 }).cooldownS).toBe(120);
    expect(sanitizeSettings({ cooldownS: "5" }).cooldownS).toBe(0);
  });

  it("uses the level default warm-up when it is missing", () => {
    expect(sanitizeSettings({ level: "beginner" }).warmupS).toBe(180);
    expect(sanitizeSettings({ level: "beginner", warmupS: 0 }).warmupS).toBe(0);
  });

  it("replaces unknown enum values by the defaults", () => {
    expect(sanitizeSettings({ level: "expert" }).level).toBe("intermediate");
    expect(sanitizeSettings({ format: "emom" }).format).toBe("tabata");
    expect(sanitizeSettings({ format: "tabata", exerciseMode: "random" }).exerciseMode).toBe("single");
    expect(sanitizeSettings({ format: "hiit", exerciseMode: "random" }).exerciseMode).toBe("circuit");
    expect(sanitizeSettings({ format: "hiit", exerciseMode: "alternate" }).exerciseMode).toBe("alternate");
  });

  it("keeps known equipment once, in the canonical order", () => {
    expect(sanitizeSettings({ equipment: ["kettlebell", "rope", "rope", "bike", 3, null] }).equipment).toEqual(["rope", "kettlebell"]);
    expect(sanitizeSettings({ equipment: "rope" }).equipment).toEqual([]);
  });

  it("keeps booleans and replaces anything else by the default", () => {
    const settings = sanitizeSettings({ lowImpact: true, sound: false, voice: "no", vibration: 0 });
    expect(settings).toMatchObject({ lowImpact: true, sound: false, voice: true, vibration: true });
  });

  it("keeps well-formed move keys in order and drops the others", () => {
    const tooLong = "a".repeat(65);
    const settings = sanitizeSettings({
      moves: ["burpee", " jump_squat ", "", "   ", 42, null, "__proto__", "a b", "x.y", tooLong, "kb-swing", "burpee"],
    });
    expect(settings.moves).toEqual(["burpee", "jump_squat", "kb-swing", "burpee"]);
    expect(sanitizeSettings({ moves: "burpee" }).moves).toEqual([]);
  });

  it("drops unknown moves when the caller gives the catalog predicate", () => {
    const known = new Set(["burpee", "squat"]);
    const settings = sanitizeSettings({ moves: ["burpee", "ghost", "squat"] }, { isKnownMove: (key) => known.has(key) });
    expect(settings.moves).toEqual(["burpee", "squat"]);
    // A predicate that throws rejects the key, sanitizing still does not throw
    const throwing = () => {
      throw new Error("boom");
    };
    expect(sanitizeSettings({ moves: ["burpee"] }, { isKnownMove: throwing }).moves).toEqual([]);
  });

  it("caps the number of moves", () => {
    const moves = Array.from({ length: MAX_MOVES + 10 }, (_, i) => `move_${i}`);
    expect(sanitizeSettings({ moves }).moves).toHaveLength(MAX_MOVES);
  });

  it("always writes version 1 and is idempotent", () => {
    const once = sanitizeSettings({ v: 7, format: "hiit", workS: 33.3, moves: ["burpee"], equipment: ["rope"], level: "advanced" });
    expect(once.v).toBe(1);
    expect(sanitizeSettings(once)).toEqual(once);
  });

  it("returns a copy: editing the result never edits the input", () => {
    const input = { ...defaultSettings(), moves: ["burpee"], equipment: ["rope"] as HiitSettings["equipment"] };
    const output = sanitizeSettings(input);
    output.moves.push("squat");
    output.equipment.push("kettlebell");
    expect(input.moves).toEqual(["burpee"]);
    expect(input.equipment).toEqual(["rope"]);
  });
});

describe("isStartable", () => {
  it("needs at least one well-formed (and known) move", () => {
    expect(isStartable(defaultSettings())).toBe(false);
    expect(isStartable({ ...defaultSettings(), moves: ["burpee"] })).toBe(true);
    expect(isStartable({ ...defaultSettings(), moves: [""] })).toBe(false);
    expect(isStartable({ ...defaultSettings(), moves: ["ghost"] }, (key) => key === "burpee")).toBe(false);
    expect(isStartable({ ...defaultSettings(), moves: ["ghost", "burpee"] }, (key) => key === "burpee")).toBe(true);
  });
});

describe("presets", () => {
  it("has the four HIIT presets of the spec", () => {
    expect(HIIT_PRESETS.map((p) => [p.id, p.workS, p.restS, p.rounds])).toEqual([
      ["discovery", 20, 40, 8],
      ["classic", 30, 30, 10],
      ["intense", 40, 20, 10],
      ["extreme", 45, 15, 12],
    ]);
    for (const preset of HIIT_PRESETS) {
      expect(preset.workS).toBeGreaterThanOrEqual(LIMITS.workS.min);
      expect(preset.workS).toBeLessThanOrEqual(LIMITS.workS.max);
      expect(preset.rounds).toBeLessThanOrEqual(LIMITS.rounds.max);
    }
  });

  it("applies a preset (switching to HIIT) and keeps the other settings", () => {
    const start = { ...defaultSettings(), blocks: 3, moves: ["burpee", "squat"], lowImpact: true };
    const settings = applyPreset(start, "intense");
    expect(settings).toMatchObject({ format: "hiit", workS: 40, restS: 20, rounds: 10, blocks: 3, lowImpact: true });
    expect(settings.moves).toEqual(["burpee", "squat"]);
    expect(matchingPreset(settings)).toBe("intense");
    expect(matchingPreset({ ...settings, workS: 41 })).toBeNull();
    expect(matchingPreset(defaultSettings())).toBeNull();
  });
});

describe("rangesFor", () => {
  it("fixes the Tabata work, rest and rounds and limits its blocks", () => {
    const tabata = rangesFor("tabata");
    expect(tabata.workS).toMatchObject({ min: 20, max: 20 });
    expect(tabata.restS).toMatchObject({ min: 10, max: 10 });
    expect(tabata.rounds).toMatchObject({ min: 8, max: 8 });
    expect(tabata.blocks).toMatchObject({ min: 1, max: 6 });
    expect(tabata.blockRestS).toMatchObject({ min: 30, max: 180 });
    expect(rangesFor("hiit").blocks).toMatchObject({ min: 1, max: 10 });
    expect(rangesFor("hiit").restS).toMatchObject({ min: 0, max: 300 });
  });
});
