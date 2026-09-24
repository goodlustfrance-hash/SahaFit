import { describe, expect, it } from "vitest";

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

describe.each(Object.entries({ en: hiitEn, ...OTHERS }))("hiit moves in %s", (_locale, messages) => {
  it("names every catalog move with a name and a cue, and nothing else", () => {
    expect(Object.keys(messages.moves).sort()).toEqual([...HIIT_MOVE_KEYS].sort());
    for (const [key, text] of Object.entries(messages.moves)) {
      expect({ key, fields: Object.keys(text).sort() }).toEqual({ key, fields: ["cue", "name"] });
      expect({ key, name: text.name.trim() !== "", cue: text.cue.trim() !== "" }).toEqual({ key, name: true, cue: true });
    }
  });
});
