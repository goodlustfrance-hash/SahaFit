import { describe, expect, it } from "vitest";

import { heartRateZhCn } from "./heart-rate.zh-CN";
import { heartRateRu } from "./heart-rate.ru";
import { heartRatePt } from "./heart-rate.pt";
import { heartRateFr } from "./heart-rate.fr";
import { heartRateEs } from "./heart-rate.es";
import { heartRateEn } from "./heart-rate.en";
import { heartRateAr } from "./heart-rate.ar";

function flatEntries(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => flatEntries(child, prefix ? `${prefix}.${key}` : key));
}

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

const OTHERS = { fr: heartRateFr, es: heartRateEs, pt: heartRatePt, ru: heartRateRu, "zh-CN": heartRateZhCn, ar: heartRateAr };

describe("heart_rate namespace", () => {
  it("gives every language the English keys, with the same placeholders and no empty message", () => {
    const english = new Map(flatEntries(heartRateEn));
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

  it("has a message for every camera error", () => {
    expect(Object.keys(heartRateEn.error).sort()).toEqual(["busy", "denied", "generic", "insecure", "no_camera", "unsupported"]);
  });
});
