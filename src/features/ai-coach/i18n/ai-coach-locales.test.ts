import { describe, expect, it } from "vitest";

import { CHAT_ERROR_CODES } from "../ui/chat-stream";
import { aiCoachZhCn } from "./ai-coach.zh-CN";
import { aiCoachRu } from "./ai-coach.ru";
import { aiCoachPt } from "./ai-coach.pt";
import { aiCoachFr } from "./ai-coach.fr";
import { aiCoachEs } from "./ai-coach.es";
import { aiCoachEn } from "./ai-coach.en";
import { aiCoachAr } from "./ai-coach.ar";

/** Flattened [key, message] pairs of a nested locale object ("consent.title", "remaining#one"). */
function flatEntries(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => flatEntries(child, prefix ? `${prefix}.${key}` : key));
}

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();
const baseKey = (key: string) => key.split("#", 1)[0];

// Plural categories each language may use (next-international picks "#zero" for 0, then Intl.PluralRules, then "#other").
// Same table as home-locales.test.ts: every namespace is read by the same next-international instance.
const PLURAL_CATEGORIES: Record<string, string[]> = {
  en: ["zero", "one", "other"],
  fr: ["zero", "one", "many", "other"],
  es: ["zero", "one", "many", "other"],
  pt: ["zero", "one", "many", "other"],
  ru: ["zero", "one", "few", "many", "other"],
  "zh-CN": ["zero", "other"],
  ar: ["zero", "one", "two", "few", "many", "other"],
};

const OTHERS = { fr: aiCoachFr, es: aiCoachEs, pt: aiCoachPt, ru: aiCoachRu, "zh-CN": aiCoachZhCn, ar: aiCoachAr };

const english = flatEntries(aiCoachEn);
const englishPlain = english.filter(([key]) => !key.includes("#")).map(([key]) => key);
const englishPluralBases = [...new Set(english.filter(([key]) => key.includes("#")).map(([key]) => baseKey(key)))];
// Placeholders of a plural base come from its English "#other" form (the "#zero" form may legitimately omit {count})
const englishPlaceholders = new Map<string, string[]>([
  ...english.filter(([key]) => !key.includes("#")).map(([key, text]): [string, string[]] => [key, placeholders(text)]),
  ...english.filter(([key]) => key.endsWith("#other")).map(([key, text]): [string, string[]] => [baseKey(key), placeholders(text)]),
]);

describe("ai_coach namespace in English (the reference)", () => {
  it("never leaves a message empty and gives every plural an #other form in English categories", () => {
    for (const [key, text] of english) expect({ key, empty: text.trim() === "" }).toEqual({ key, empty: false });
    const keys = new Set(english.map(([key]) => key));
    for (const base of englishPluralBases) expect({ base, other: keys.has(`${base}#other`) }).toEqual({ base, other: true });
    for (const [key] of english.filter(([entry]) => entry.includes("#"))) {
      expect({ key, category: PLURAL_CATEGORIES.en.includes(key.split("#")[1]) }).toEqual({ key, category: true });
    }
  });

  it("has a message for every error the chat can show", () => {
    // Two more texts for the quota: without the number of messages, and for the messages offered once
    expect(Object.keys(aiCoachEn.errors).sort()).toEqual([...CHAT_ERROR_CODES, "quota_generic", "quota_free"].sort());
  });
});

describe.each(Object.entries(OTHERS))("ai_coach namespace in %s", (locale, messages) => {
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

  it("keeps the placeholders of English, never leaves a message empty and is really translated", () => {
    for (const [key, text] of entries) {
      const expected = englishPlaceholders.get(key.includes("#") ? baseKey(key) : key) ?? [];
      // A plural form may omit {count} (e.g. "one message left"), but never use a placeholder English does not have
      expect({ key, extra: placeholders(text).filter((name) => !expected.includes(name)) }).toEqual({ key, extra: [] });
      if (!key.includes("#")) expect({ key, placeholders: placeholders(text) }).toEqual({ key, placeholders: expected });
      expect({ key, empty: text.trim() === "" }).toEqual({ key, empty: false });
    }
    // Sentences copied from English would mean a missing translation (short labels like "Coach" may legitimately match)
    const englishText = new Map(english);
    const copied = entries.filter(([key, text]) => text.length > 20 && englishText.get(key) === text).map(([key]) => key);
    expect({ locale, copied }).toEqual({ locale, copied: [] });
  });
});

describe("ai_coach namespace in Portuguese", () => {
  it("addresses the member formally, like the rest of the Portuguese app (o seu perfil, pergunte)", () => {
    const informal = flatEntries(aiCoachPt).filter(([, text]) => /\b(tu|teu|tua|teus|tuas)\b|\w-te\b/i.test(text));
    expect(informal).toEqual([]);
  });
});

describe("ai_coach namespace in French", () => {
  it("uses tutoiement", () => {
    const formal = flatEntries(aiCoachFr).filter(([, text]) => /\b(vous|votre|vos)\b/i.test(text));
    expect(formal).toEqual([]);
  });
});

describe.each(Object.entries({ en: aiCoachEn, ...OTHERS }))("ai_coach safety texts in %s", (locale, messages) => {
  it("promise no round-the-clock coach and keep the numbers in the emergency list, not in the footer text", () => {
    const allHours = /24|night|nuit|noche|noite|ночью|日夜|ليلًا/i;
    expect({ locale, tagline: allHours.test(messages.tagline) }).toEqual({ locale, tagline: false });
    expect({ locale, disclaimer: /\d/.test(messages.disclaimer) }).toEqual({ locale, disclaimer: false });
    expect({ locale, fallback: messages.emergency.elsewhere.includes("{number}") }).toEqual({ locale, fallback: true });
  });
});

describe.each(Object.entries({ en: aiCoachEn, ...OTHERS }))("ai_coach consent in %s", (locale, messages) => {
  it("names the country of the connection among what goes to the AI provider (sent with each message for the emergency numbers)", () => {
    const country = /country|pays|país|страна|国家|بلد/i;
    expect({ locale, country: country.test(messages.consent.provider) }).toEqual({ locale, country: true });
  });
});
