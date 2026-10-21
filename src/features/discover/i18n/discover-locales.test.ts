import path from "path";
import fs from "fs";

import { describe, expect, it } from "vitest";

import { EXERCISES_FIGURE } from "../lib/figures";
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

  it("only claims the figures of the library: more than 900 exercises (the page's 900+) and 36 Pilates moves", () => {
    const file = path.join(process.cwd(), "data", "free-exercise-db", "exercises.json");
    const dataset = JSON.parse(fs.readFileSync(file, "utf8")) as unknown[];
    expect(dataset.length + PILATES_DRILLS.length).toBeGreaterThanOrEqual(EXERCISES_FIGURE);
    expect(PILATES_DRILLS).toHaveLength(36);
    for (const [locale, messages] of Object.entries({ en: discoverEn, ...OTHERS })) {
      expect({ locale, pilates: /\b36\b/.test(messages.pilates_text) }).toEqual({ locale, pilates: true });
    }
  });

  it("answers the store apps' visitors without naming another platform, a store or a web address", () => {
    // What the iPhone app may never show (Apple 2.3.10 and 3.1.1), in every script of the site
    const elsewhere = /android|iphone|\bios\b|app ?store|google|apk|stripe|saha-fit\.com|https?:|андроид|安卓|苹果|أندرويد|آيفون/i;
    for (const [locale, messages] of Object.entries({ en: discoverEn, ...OTHERS })) {
      expect({ locale, answer: elsewhere.test(messages.faq_a1_app) }).toEqual({ locale, answer: false });
      // The browser's answer points to both pages
      expect({ locale, links: placeholders(messages.faq_a1) }).toEqual({ locale, links: ["android", "iphone"] });
    }
  });

  it("promises neither round-the-clock answers nor weight loss", () => {
    const allHours = /24\s?h?\s?\/\s?24|24\/7|day (and|or) night|jour et nuit|de (día|dia) (o|ou) de (noche|noite)/i;
    const allHoursElsewhere = /على مدار الساعة|全天候|ليلًا ونهارًا/;
    const weightLoss = /perte de poids|perdre du poids|lose weight|weight[- ]loss|perder peso|похуд|减重|减脂|فقدان الوزن/i;
    const coachTold = /est prévenu|is told/i;
    const claims = { test: (text: string) => [allHours, allHoursElsewhere, weightLoss, coachTold].some((claim) => claim.test(text)) };
    for (const [locale, messages] of Object.entries({ en: discoverEn, ...OTHERS })) {
      const found = flatEntries(messages).filter(([, text]) => claims.test(text)).map(([key]) => key);
      expect({ locale, found }).toEqual({ locale, found: [] });
    }
  });
});
