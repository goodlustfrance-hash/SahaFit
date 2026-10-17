import path from "path";
import fs from "fs";

import { describe, expect, it } from "vitest";

import { PILATES_DRILLS } from "../../../../scripts/pilates-drills";
import { discoverZhCn } from "./discover.zh-CN";
import { discoverRu } from "./discover.ru";
import { discoverPt } from "./discover.pt";
import { discoverFr } from "./discover.fr";
import { discoverEs } from "./discover.es";
import { discoverEn } from "./discover.en";
import { discoverAr } from "./discover.ar";

function flatEntries(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => flatEntries(child, prefix ? `${prefix}.${key}` : key));
}

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

const OTHERS = { fr: discoverFr, es: discoverEs, pt: discoverPt, ru: discoverRu, "zh-CN": discoverZhCn, ar: discoverAr };

describe("discover namespace", () => {
  it("gives every language the English keys, with the same placeholders and no empty message", () => {
    const english = new Map(flatEntries(discoverEn));
    for (const [locale, messages] of Object.entries(OTHERS)) {
      const entries = new Map(flatEntries(messages));
      expect({ locale, keys: [...entries.keys()].sort() }).toEqual({ locale, keys: [...english.keys()].sort() });
      for (const [key, text] of english) {
        const translated = entries.get(key) ?? "";
        expect({ locale, key, empty: translated.trim() === "" }).toEqual({ locale, key, empty: false });
        expect({ locale, key, placeholders: placeholders(translated) }).toEqual({ locale, key, placeholders: placeholders(text) });
      }
    }
  });

  it("only claims the figures of the library: more than 900 exercises and 36 Pilates moves", () => {
    const file = path.join(process.cwd(), "data", "free-exercise-db", "exercises.json");
    const dataset = JSON.parse(fs.readFileSync(file, "utf8")) as unknown[];
    expect(dataset.length + PILATES_DRILLS.length).toBeGreaterThan(900);
    expect(PILATES_DRILLS).toHaveLength(36);
    for (const [locale, messages] of Object.entries({ en: discoverEn, ...OTHERS })) {
      expect({ locale, exercises: /\b900\b/.test(messages.exercises_title) }).toEqual({ locale, exercises: true });
      expect({ locale, pilates: /\b36\b/.test(messages.pilates_text) }).toEqual({ locale, pilates: true });
    }
  });
});
