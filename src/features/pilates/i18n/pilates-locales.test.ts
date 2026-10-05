import { describe, expect, it } from "vitest";

import { pilatesZhCn } from "./pilates.zh-CN";
import { pilatesRu } from "./pilates.ru";
import { pilatesPt } from "./pilates.pt";
import { pilatesFr } from "./pilates.fr";
import { pilatesEs } from "./pilates.es";
import { pilatesEn } from "./pilates.en";
import { pilatesAr } from "./pilates.ar";

/** Flattened [key, message] pairs of a nested locale object ("week.title", "week.streak#one"). */
function flatEntries(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => flatEntries(child, prefix ? `${prefix}.${key}` : key));
}

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();
const baseKey = (key: string) => key.split("#", 1)[0];

// Plural categories each language may use (next-international picks "#zero" for 0, then Intl.PluralRules, then "#other").
// Same table as hiit-locales.test.ts and running-locales.test.ts: every namespace is read by the same next-international instance.
const PLURAL_CATEGORIES: Record<string, string[]> = {
  en: ["zero", "one", "other"],
  fr: ["zero", "one", "many", "other"],
  es: ["zero", "one", "many", "other"],
  pt: ["zero", "one", "many", "other"],
  ru: ["zero", "one", "few", "many", "other"],
  "zh-CN": ["zero", "other"],
  ar: ["zero", "one", "two", "few", "many", "other"],
};

const OTHERS = { fr: pilatesFr, es: pilatesEs, pt: pilatesPt, ru: pilatesRu, "zh-CN": pilatesZhCn, ar: pilatesAr };

const english = flatEntries(pilatesEn);
const englishPlain = english.filter(([key]) => !key.includes("#")).map(([key]) => key);
const englishPluralBases = [...new Set(english.filter(([key]) => key.includes("#")).map(([key]) => baseKey(key)))];
// Placeholders of a plural base come from its English "#other" form (the "#zero" form may legitimately omit {count})
const englishPlaceholders = new Map<string, string[]>([
  ...english.filter(([key]) => !key.includes("#")).map(([key, text]): [string, string[]] => [key, placeholders(text)]),
  ...english.filter(([key]) => key.endsWith("#other")).map(([key, text]): [string, string[]] => [baseKey(key), placeholders(text)]),
]);

describe("pilates namespace in English (the reference)", () => {
  it("never leaves a message empty and gives every plural an #other form in English categories", () => {
    for (const [key, text] of english) expect({ key, empty: text.trim() === "" }).toEqual({ key, empty: false });
    const keys = new Set(english.map(([key]) => key));
    for (const base of englishPluralBases) expect({ base, other: keys.has(`${base}#other`) }).toEqual({ base, other: true });
    for (const [key] of english.filter(([entry]) => entry.includes("#"))) {
      expect({ key, category: PLURAL_CATEGORIES.en.includes(key.split("#")[1]) }).toEqual({ key, category: true });
    }
  });
});

describe.each(Object.entries(OTHERS))("pilates namespace in %s", (locale, messages) => {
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
      // A plural form may omit {count} (e.g. "one day in a row"), but never use a placeholder English does not have
      expect({ key, extra: placeholders(text).filter((name) => !expected.includes(name)) }).toEqual({ key, extra: [] });
      if (!key.includes("#")) expect({ key, placeholders: placeholders(text) }).toEqual({ key, placeholders: expected });
      expect({ key, empty: text.trim() === "" }).toEqual({ key, empty: false });
    }
  });
});

describe("pilates namespace in Portuguese", () => {
  it("addresses the user formally, like the rest of the Portuguese app (o seu perfil, escolha)", () => {
    const informal = flatEntries(pilatesPt).filter(([, text]) => /\b(tu|teu|tua|teus|tuas)\b|\w-te\b/i.test(text));
    expect(informal).toEqual([]);
  });
});

describe("pilates namespace in French", () => {
  it("keeps a no-break space before the double punctuation marks (French typography)", () => {
    const broken = flatEntries(pilatesFr).filter(([, text]) => / [:;!?]/.test(text));
    expect(broken).toEqual([]);
  });
});
