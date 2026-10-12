import { describe, expect, it } from "vitest";

import { accountZhCN } from "./account.zh-CN";
import { accountRu } from "./account.ru";
import { accountPt } from "./account.pt";
import { accountFr } from "./account.fr";
import { accountEs } from "./account.es";
import { accountEn } from "./account.en";
import { accountAr } from "./account.ar";

function flatEntries(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => flatEntries(child, prefix ? `${prefix}.${key}` : key));
}

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

const ALL = { en: accountEn, fr: accountFr, es: accountEs, pt: accountPt, ru: accountRu, "zh-CN": accountZhCN, ar: accountAr };

describe("account namespace", () => {
  it("gives every language the English keys, with the same placeholders and no empty message", () => {
    const english = new Map(flatEntries(accountEn));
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

  it("names only the App Store, and never the website nor the Android app, in the texts of the iPhone app", () => {
    for (const [locale, messages] of Object.entries(ALL)) {
      const { delete: dialog, deletion_page: page } = messages;
      for (const text of [page.kept_ios, page.subscription_ios])
        expect({ locale, text, other: /Google|Android/.test(text) }).toEqual({ locale, text, other: false });
      for (const text of [dialog.web_subscription_app, dialog.store_subscription_other]) {
        const named = /App Store|Google|Android|site|web|网站|сайт|موقع/i.test(text);
        expect({ locale, text, named }).toEqual({ locale, text, named: false });
      }
    }
  });

  it("gives the website and the Android app the same payment, never Google Play", () => {
    for (const [locale, messages] of Object.entries(ALL)) {
      const { delete: dialog, deletion_page: page } = messages;
      expect(Object.keys(page).filter((key) => key.endsWith("_android"))).toEqual([]);
      for (const text of [page.kept, page.subscription, dialog.web_subscription]) {
        expect({ locale, text, googlePlay: /Google Play/.test(text) }).toEqual({ locale, text, googlePlay: false });
      }
      for (const text of [page.subscription, dialog.web_subscription]) {
        expect({ locale, text, android: /Android/.test(text) }).toEqual({ locale, text, android: true });
      }
    }
  });

  it("names no store on the website's page: a purchase made in a store (an older one too) is handled in that store", () => {
    for (const [locale, { deletion_page: page }] of Object.entries(ALL)) {
      for (const text of [page.kept, page.subscription]) {
        expect({ locale, text, store: /App Store|Google|Apple|iPhone/.test(text) }).toEqual({ locale, text, store: false });
      }
      // The iPhone app's own texts keep naming the App Store
      expect({ locale, appStore: /App Store/.test(page.subscription_ios) }).toEqual({ locale, appStore: true });
    }
  });
});
