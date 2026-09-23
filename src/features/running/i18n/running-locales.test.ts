import { describe, expect, it } from "vitest";

import { runningZhCn } from "./running.zh-CN";
import { runningRu } from "./running.ru";
import { runningPt } from "./running.pt";
import { runningFr } from "./running.fr";
import { runningEs } from "./running.es";
import { runningEn } from "./running.en";
import { runningAr } from "./running.ar";
import { runningHistoryZhCn } from "./running-history.zh-CN";
import { runningHistoryRu } from "./running-history.ru";
import { runningHistoryPt } from "./running-history.pt";
import { runningHistoryFr } from "./running-history.fr";
import { runningHistoryEs } from "./running-history.es";
import { runningHistoryEn } from "./running-history.en";
import { runningHistoryAr } from "./running-history.ar";

/** Flattened [key, message] pairs of a nested locale object ("setup.title", "runs_count#one"). */
function flatEntries(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => flatEntries(child, prefix ? `${prefix}.${key}` : key));
}

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();
const baseKey = (key: string) => key.split("#", 1)[0];

// Plural categories each language may use (next-international picks "#zero" for 0, then Intl.PluralRules, then "#other")
const PLURAL_CATEGORIES: Record<string, string[]> = {
  en: ["zero", "one", "other"],
  fr: ["zero", "one", "many", "other"],
  es: ["zero", "one", "many", "other"],
  pt: ["zero", "one", "many", "other"],
  ru: ["zero", "one", "few", "many", "other"],
  "zh-CN": ["zero", "other"],
  ar: ["zero", "one", "two", "few", "many", "other"],
};

const NAMESPACES = [
  {
    name: "running",
    en: runningEn,
    others: { fr: runningFr, es: runningEs, pt: runningPt, ru: runningRu, "zh-CN": runningZhCn, ar: runningAr },
  },
  {
    name: "running_history",
    en: runningHistoryEn,
    others: {
      fr: runningHistoryFr,
      es: runningHistoryEs,
      pt: runningHistoryPt,
      ru: runningHistoryRu,
      "zh-CN": runningHistoryZhCn,
      ar: runningHistoryAr,
    },
  },
];

describe.each(NAMESPACES)("$name namespace in every locale", ({ en, others }) => {
  const english = flatEntries(en);
  const englishPlain = english.filter(([key]) => !key.includes("#")).map(([key]) => key);
  const englishPluralBases = [...new Set(english.filter(([key]) => key.includes("#")).map(([key]) => baseKey(key)))];
  // Placeholders of a plural base, from the English "#other" form
  const englishPlaceholders = new Map(english.map(([key, text]) => [key.includes("#") ? baseKey(key) : key, placeholders(text)]));

  describe.each(Object.entries(others))("%s", (locale, messages) => {
    const entries = flatEntries(messages);

    it("has every non-plural key of English and no other", () => {
      expect(entries.filter(([key]) => !key.includes("#")).map(([key]) => key).sort()).toEqual([...englishPlain].sort());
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
        // A plural form may omit {count} (e.g. "one run"), but never use a placeholder English does not have
        expect({ key, extra: placeholders(text).filter((name) => !expected.includes(name)) }).toEqual({ key, extra: [] });
        if (!key.includes("#")) expect({ key, placeholders: placeholders(text) }).toEqual({ key, placeholders: expected });
        expect({ key, empty: text.trim() === "" }).toEqual({ key, empty: false });
      }
    });
  });
});
