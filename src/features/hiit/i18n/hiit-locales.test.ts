import { describe, expect, it } from "vitest";

import { VIDEO_ROUTINES } from "../model/video-routines";
import { HIIT_MOVE_KEYS } from "../model/hiit-moves";
import { hiitZhCn } from "./hiit.zh-CN";
import { hiitRu } from "./hiit.ru";
import { hiitPt } from "./hiit.pt";
import { hiitFr } from "./hiit.fr";
import { hiitEs } from "./hiit.es";
import { hiitEn } from "./hiit.en";
import { hiitAr } from "./hiit.ar";
import { hiitUiEn } from "./hiit-ui.en";

/** Flattened [key, message] pairs of a nested locale object ("setup.title", "summary.sets#one"). */
function flatEntries(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => flatEntries(child, prefix ? `${prefix}.${key}` : key));
}

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();
const baseKey = (key: string) => key.split("#", 1)[0];

// Plural categories each language may use (next-international picks "#zero" for 0, then Intl.PluralRules, then "#other").
// Same table as running-locales.test.ts: both namespaces are read by the same next-international instance.
const PLURAL_CATEGORIES: Record<string, string[]> = {
  en: ["zero", "one", "other"],
  fr: ["zero", "one", "many", "other"],
  es: ["zero", "one", "many", "other"],
  pt: ["zero", "one", "many", "other"],
  ru: ["zero", "one", "few", "many", "other"],
  "zh-CN": ["zero", "other"],
  ar: ["zero", "one", "two", "few", "many", "other"],
};

const OTHERS = { fr: hiitFr, es: hiitEs, pt: hiitPt, ru: hiitRu, "zh-CN": hiitZhCn, ar: hiitAr };

const english = flatEntries(hiitEn);
const englishPlain = english.filter(([key]) => !key.includes("#")).map(([key]) => key);
const englishPluralBases = [...new Set(english.filter(([key]) => key.includes("#")).map(([key]) => baseKey(key)))];
// Placeholders of a plural base come from its English "#other" form (the "#zero" form may legitimately omit {count})
const englishPlaceholders = new Map<string, string[]>([
  ...english.filter(([key]) => !key.includes("#")).map(([key, text]): [string, string[]] => [key, placeholders(text)]),
  ...english.filter(([key]) => key.endsWith("#other")).map(([key, text]): [string, string[]] => [baseKey(key), placeholders(text)]),
]);

describe("hiit namespace in English (the reference)", () => {
  it("never leaves a message empty and gives every plural an #other form in English categories", () => {
    for (const [key, text] of english) expect({ key, empty: text.trim() === "" }).toEqual({ key, empty: false });
    const keys = new Set(english.map(([key]) => key));
    for (const base of englishPluralBases) expect({ base, other: keys.has(`${base}#other`) }).toEqual({ base, other: true });
    for (const [key] of english.filter(([entry]) => entry.includes("#"))) {
      expect({ key, category: PLURAL_CATEGORIES.en.includes(key.split("#")[1]) }).toEqual({ key, category: true });
    }
  });

  it("keeps the UI groups apart from the composed live and moves dictionaries", () => {
    // hiit.<l>.ts spreads the UI strings then sets "live" and "moves": a UI group with one of these names would be overwritten
    expect(Object.keys(hiitUiEn)).not.toContain("live");
    expect(Object.keys(hiitUiEn)).not.toContain("moves");
  });
});

describe.each(Object.entries(OTHERS))("hiit namespace in %s", (locale, messages) => {
  const entries = flatEntries(messages);

  it("has every non-plural key of English and no other", () => {
    expect(
      entries
        .filter(([key]) => !key.includes("#"))
        .map(([key]) => key)
        .sort(),
    ).toEqual([...englishPlain].sort());
  });

  it("has an #other form for every English plural and only valid categories", () => {
    const keys = new Set(entries.map(([key]) => key));
    for (const base of englishPluralBases) expect({ base, other: keys.has(`${base}#other`) }).toEqual({ base, other: true });
    for (const [key] of entries.filter(([entry]) => entry.includes("#"))) {
      expect({ key, known: englishPluralBases.includes(baseKey(key)) }).toEqual({ key, known: true });
      expect({ key, category: PLURAL_CATEGORIES[locale].includes(key.split("#")[1]) }).toEqual({ key, category: true });
    }
  });

  it("keeps the placeholders of English and never leaves a message empty", () => {
    for (const [key, text] of entries) {
      const expected = englishPlaceholders.get(key.includes("#") ? baseKey(key) : key) ?? [];
      // A plural form may omit {count} (e.g. "one set"), but never use a placeholder English does not have
      expect({ key, extra: placeholders(text).filter((name) => !expected.includes(name)) }).toEqual({ key, extra: [] });
      if (!key.includes("#")) expect({ key, placeholders: placeholders(text) }).toEqual({ key, placeholders: expected });
      expect({ key, empty: text.trim() === "" }).toEqual({ key, empty: false });
    }
  });
});

// The live screen shows a cue on two lines (line-clamp-2, text-sm) next to the move thumbnail: at 360 px that holds about
// 72 Latin, Cyrillic or Arabic characters, and half as many full-width Chinese ones. A longer cue loses its end, often the
// landing instruction (measured in headless Chrome, with the app fonts, during the module review).
const MAX_CUE_LENGTH: Record<string, number> = { "zh-CN": 36 };

describe.each(Object.entries({ en: hiitEn, ...OTHERS }))("hiit moves in %s", (locale, messages) => {
  it("names every catalog move with a name and a cue, and nothing else", () => {
    expect(Object.keys(messages.moves).sort()).toEqual([...HIIT_MOVE_KEYS].sort());
    for (const [key, text] of Object.entries(messages.moves)) {
      expect({ key, fields: Object.keys(text).sort() }).toEqual({ key, fields: ["cue", "name"] });
      expect({ key, name: text.name.trim() !== "", cue: text.cue.trim() !== "" }).toEqual({ key, name: true, cue: true });
    }
  });

  it("keeps every cue short enough to show whole on a 360 px phone", () => {
    const max = MAX_CUE_LENGTH[locale] ?? 72;
    for (const [key, text] of Object.entries(messages.moves)) {
      expect({ key, length: [...text.cue].length }).toEqual({ key, length: Math.min([...text.cue].length, max) });
    }
  });
});

describe("hiit namespace in Portuguese", () => {
  it("addresses the user formally, like the rest of the Portuguese app (o seu perfil, mantenha)", () => {
    const informal = flatEntries(hiitPt).filter(([, text]) => /\b(tu|teu|tua|teus|tuas)\b|\w-te\b/i.test(text));
    expect(informal).toEqual([]);
  });
});

// Weight-loss and fat-burning promises in every language of the site, the YouTube titles' "perte de gras",
// "brûle-graisses" and "Fat Burning" included
const WEIGHT_LOSS = /perte de (poids|gras)|perdre du poids|weight[- ]loss|lose weight|perder peso|похуд|减重|减脂|فقدان الوزن/i;
const FAT_BURNING = /graisse|\bgras\b|\bfat\b|br[uû]le|\bburn|grasa|gordura|жиросжиг|燃脂|الدهون/i;
const promisesWeightLoss = (text: string) => WEIGHT_LOSS.test(text) || FAT_BURNING.test(text);

describe.each(Object.entries({ en: hiitEn, ...OTHERS }))("hiit video sessions in %s", (locale, messages) => {
  it("promise neither weight loss nor fat burning: cardio to follow with a coach on video", () => {
    const found = flatEntries(messages.videos)
      .filter(([, text]) => promisesWeightLoss(text))
      .map(([key]) => key);
    expect({ locale, found }).toEqual({ locale, found: [] });
  });
});

describe("hiit follow-along video titles", () => {
  it("promise neither weight loss nor fat burning either: each one is a card heading and a player title, in every language", () => {
    const found = VIDEO_ROUTINES.filter((routine) => promisesWeightLoss(routine.title)).map((routine) => routine.title);
    expect(found).toEqual([]);
  });

  it("catches the promises the published titles made", () => {
    for (const title of ["20MIN CARDIO BRÛLE-GRAISSES EXPRESS !", "Perte de gras, tonification", "HIIT BRULE GRAISSE", "15 Minute Fat Burning TABATA"]) {
      expect({ title, caught: promisesWeightLoss(title) }).toEqual({ title, caught: true });
    }
  });
});
