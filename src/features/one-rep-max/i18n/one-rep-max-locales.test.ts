import { describe, expect, it } from "vitest";

import { oneRepMaxZhCn } from "./one-rep-max.zh-CN";
import { oneRepMaxRu } from "./one-rep-max.ru";
import { oneRepMaxPt } from "./one-rep-max.pt";
import { oneRepMaxFr } from "./one-rep-max.fr";
import { oneRepMaxEs } from "./one-rep-max.es";
import { oneRepMaxEn } from "./one-rep-max.en";
import { oneRepMaxAr } from "./one-rep-max.ar";

function flatEntries(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => flatEntries(child, prefix ? `${prefix}.${key}` : key));
}

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

const OTHERS = { fr: oneRepMaxFr, es: oneRepMaxEs, pt: oneRepMaxPt, ru: oneRepMaxRu, "zh-CN": oneRepMaxZhCn, ar: oneRepMaxAr };

describe("one_rep_max namespace", () => {
  it("gives every language the English keys, with the same placeholders and no empty message", () => {
    const english = new Map(flatEntries(oneRepMaxEn));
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
});
