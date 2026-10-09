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

  it("names only the platform's own store, and never the website, in the texts of the store app", () => {
    for (const [locale, messages] of Object.entries(ALL)) {
      const { delete: dialog, deletion_page: page } = messages;
      for (const text of [page.kept_ios, page.subscription_ios])
        expect({ locale, text, other: /Google/.test(text) }).toEqual({ locale, text, other: false });
      for (const text of [page.kept_android, page.subscription_android]) {
        expect({ locale, text, other: /App Store|Apple|iPhone/.test(text) }).toEqual({ locale, text, other: false });
      }
      for (const text of [dialog.web_subscription_app, dialog.store_subscription_other]) {
        expect({ locale, text, named: /App Store|Google|site|web|网站|сайт|موقع/i.test(text) }).toEqual({ locale, text, named: false });
      }
    }
  });
});
