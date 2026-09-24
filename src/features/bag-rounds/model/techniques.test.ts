import { describe, expect, it } from "vitest";

import drillVideos from "../../../../data/free-exercise-db/videos.json";
import { TECHNIQUES, allTechniquesOf, techniqueVideoIds, techniquesOf } from "./techniques";
import { BAG_DISCIPLINES, BAG_LEVELS, COMBOS, TOKENS, comboTokens } from "./combos";

import type { Token } from "./combos";

describe("guided rounds techniques", () => {
  it("describes every technique that can be called", () => {
    expect(Object.keys(TECHNIQUES).sort()).toEqual(Object.keys(TOKENS).sort());
    for (const technique of Object.values(TECHNIQUES)) {
      expect(technique.tipFr.trim()).not.toBe("");
      expect(technique.tipEn.trim()).not.toBe("");
    }
  });

  it("has a reviewed video for every technique", () => {
    const ids = techniqueVideoIds(drillVideos);
    for (const token of Object.keys(TECHNIQUES) as Token[]) {
      expect({ token, drill: TECHNIQUES[token].drill, id: ids[token] ?? null }).toEqual({
        token,
        drill: TECHNIQUES[token].drill,
        id: (drillVideos as Record<string, string>)[TECHNIQUES[token].drill],
      });
      expect(ids[token]).toMatch(/^[A-Za-z0-9_-]{11}$/);
    }
  });

  it("ignores missing or malformed video ids", () => {
    expect(techniqueVideoIds({ "sf-jab": "not an id", constructor: "abcdefghijk" })).toEqual({});
  });

  it("parses every combo into known techniques", () => {
    for (const discipline of BAG_DISCIPLINES) {
      for (const level of BAG_LEVELS) {
        for (const combo of COMBOS[discipline][level]) {
          expect(comboTokens(combo.code).length).toBe(combo.code.split("-").length);
        }
      }
    }
    expect(comboTokens("1-2b-XX-LK")).toEqual(["1", "2b", "LK"]);
  });

  it("lists the techniques of a level once each, punches first", () => {
    const boxing = techniquesOf("boxing", "beginner");
    expect(new Set(boxing).size).toBe(boxing.length);
    expect(boxing.slice(0, 3)).toEqual(["1", "2", "3"]);
    expect(boxing).toContain("SL");
    expect(techniquesOf("muay_thai", "beginner")).toEqual(expect.arrayContaining(["T", "K", "LK", "MK", "CH"]));
    expect(allTechniquesOf("mma")).toEqual(expect.arrayContaining(["SP", "GP", "LC", "E"]));
  });
});
