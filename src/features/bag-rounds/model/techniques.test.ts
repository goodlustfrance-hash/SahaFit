import { describe, expect, it } from "vitest";
import { locales } from "locales/types";

import drillVideos from "../../../../data/free-exercise-db/videos.json";
import { TECHNIQUES, allTechniquesOf, techniqueVideoIds, techniquesOf } from "./techniques";
import { SPEECH_LANG, TECHNIQUE_TEXTS } from "./technique-texts";
import { BAG_DISCIPLINES, BAG_LEVELS, COMBOS, TOKENS, comboLabel, comboSpeech, comboTokens } from "./combos";

import type { Token } from "./combos";

describe("guided rounds techniques", () => {
  it("describes every technique that can be called", () => {
    expect(Object.keys(TECHNIQUES).sort()).toEqual([...TOKENS].sort());
  });

  it("names, calls and explains every technique in every language", () => {
    for (const locale of locales) {
      expect(Object.keys(TECHNIQUE_TEXTS[locale]).sort()).toEqual([...TOKENS].sort());
      for (const token of TOKENS) {
        const { name, speak, tip } = TECHNIQUE_TEXTS[locale][token];
        expect({ locale, token, ok: [name, speak, tip].every((text) => text.trim().length > 0) }).toEqual({ locale, token, ok: true });
      }
      expect(SPEECH_LANG[locale]).toMatch(/^[a-z]{2}-[A-Z]{2}$/);
    }
    expect(comboLabel("1-2-XX", "es")).toBe("Jab – Directo – XX");
    expect(comboSpeech("1-2b", "ru")).toBe("раз, два корпус");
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
