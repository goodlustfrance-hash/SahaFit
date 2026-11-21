import { describe, expect, it } from "vitest";
import { locales } from "locales/types";

import { GUEST_HOME_CARDS } from "../model/guest-home";
import { appHomeZhCn } from "./app-home.zh-CN";
import { appHomeRu } from "./app-home.ru";
import { appHomePt } from "./app-home.pt";
import { appHomeFr } from "./app-home.fr";
import { appHomeEs } from "./app-home.es";
import { appHomeEn } from "./app-home.en";
import { appHomeAr } from "./app-home.ar";
import { APP_HOME_TEXTS, appHomeTexts } from "./app-home-texts";

function flatEntries(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => flatEntries(child, prefix ? `${prefix}.${key}` : key));
}

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

const ALL = { en: appHomeEn, fr: appHomeFr, es: appHomeEs, pt: appHomePt, ru: appHomeRu, "zh-CN": appHomeZhCn, ar: appHomeAr };

describe("app home texts", () => {
  it("gives every language the English keys, with the same placeholders and no empty message", () => {
    const english = new Map(flatEntries(appHomeEn));
    for (const [locale, messages] of Object.entries(ALL)) {
      const entries = new Map(flatEntries(messages));
      expect({ locale, keys: [...entries.keys()].sort() }).toEqual({ locale, keys: [...english.keys()].sort() });
      for (const [key, text] of english) {
        const translated = entries.get(key) ?? "";
        expect({ locale, key, empty: translated.trim() === "" }).toEqual({ locale, key, empty: false });
        expect({ locale, key, placeholders: placeholders(translated) }).toEqual({ locale, key, placeholders: placeholders(text) });
      }
    }
  });

  it("has the texts of the site's 7 languages, French for an unknown one, and a text for every card", () => {
    expect(Object.keys(APP_HOME_TEXTS).sort()).toEqual([...locales].sort());
    expect(appHomeTexts("ar")).toBe(appHomeAr);
    expect(appHomeTexts("de")).toBe(appHomeFr);
    expect(Object.keys(appHomeEn.cards).sort()).toEqual(GUEST_HOME_CARDS.map((card) => card.key).sort());
  });

  it("names no platform, store, company, price, payment or web address: both apps read these texts", () => {
    const elsewhere = new RegExp(
      [
        "android|iphone|\\bios\\b|app ?store|google|apple|samsung|galaxy|uptodown|apk|stripe|saha-fit|https?:|www\\.",
        "[€$£]|\\bgratuit|\\bfree\\b|gratis|бесплатн|免费|مجان",
        "андроид|айфон|安卓|苹果|三星|أندرويد|آيفون|سامسونج",
      ].join("|"),
      "i",
    );
    for (const [locale, messages] of Object.entries(ALL)) {
      const found = flatEntries(messages)
        .filter(([, text]) => elsewhere.test(text))
        .map(([key]) => key);
      expect({ locale, found }).toEqual({ locale, found: [] });
    }
  });
});
