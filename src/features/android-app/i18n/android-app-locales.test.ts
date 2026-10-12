import { describe, expect, it } from "vitest";

import { fillText } from "./fill-text";
import { ANDROID_UPDATE_TEXTS, androidUpdateTexts } from "./android-update-texts";
import { ANDROID_PAGE_TEXTS, androidPageTexts } from "./android-page-texts";

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

describe.each([
  ["android_page", ANDROID_PAGE_TEXTS],
  ["android_update", ANDROID_UPDATE_TEXTS],
] as const)("%s namespace", (_, texts) => {
  it("gives every language the French keys, with the same placeholders and no empty message", () => {
    const french = Object.entries(texts.fr);
    for (const [locale, messages] of Object.entries(texts)) {
      expect({ locale, keys: Object.keys(messages).sort() }).toEqual({ locale, keys: Object.keys(texts.fr).sort() });
      for (const [key, text] of french) {
        const translated = (messages as Record<string, string>)[key];
        expect({ locale, key, empty: translated.trim() === "" }).toEqual({ locale, key, empty: false });
        expect({ locale, key, placeholders: placeholders(translated) }).toEqual({ locale, key, placeholders: placeholders(text) });
      }
    }
  });

  it("translates every language: no French sentence left in another one", () => {
    for (const [locale, messages] of Object.entries(texts)) {
      if (locale === "fr") continue;
      for (const [key, text] of Object.entries(messages)) {
        const french = (texts.fr as Record<string, string>)[key];
        // Placeholders, brand names and "Version {version}" are the same everywhere; sentences are not
        if (french.replace(/\{\w+\}/g, "").length > 24) expect({ locale, key, same: text === french }).toEqual({ locale, key, same: false });
      }
    }
  });
});

describe("Android texts", () => {
  it("never links iPhone visitors anywhere (Apple guideline 3.1.1: no way out of the App Store)", () => {
    for (const [locale, messages] of Object.entries(ANDROID_PAGE_TEXTS)) {
      expect({ locale, link: /https?:|www\.|apps\.apple|saha-fit\.com/i.test(messages.iphone_note) }).toEqual({ locale, link: false });
    }
  });

  it("speaks to the member with tu in French", () => {
    const formal = /\b(vous|votre|vos)\b/i;
    // "Lorsque vous utilisez l'appli" is Android's own wording of the location choice, quoted as the member sees it
    const texts = [...Object.values(ANDROID_PAGE_TEXTS.fr), ...Object.values(ANDROID_UPDATE_TEXTS.fr)].map((text) => text.replace("Lorsque vous utilisez l'appli", ""));
    for (const text of texts) {
      // Typography of the site: a non-breaking space inside « », so a quote mark never starts a line alone
      expect({ text, breakable: /« | »/.test(text) }).toEqual({ text, breakable: false });
    }
    for (const text of texts) expect({ text, formal: formal.test(text) }).toEqual({ text, formal: false });
  });

  it("speaks European Portuguese, like the rest of the site (pt-PT), never Brazilian", () => {
    // Brazilian words of a first draft: the site's Portuguese says ecrã, ficheiro, transferir, telemóvel, Definições
    const brazilian = /(?<![\p{L}])(tela|arquivos?|baix(ar|e|ado|ados)|celular|você|configurações|usando|vem junto)(?![\p{L}])/iu;
    for (const text of [...Object.values(ANDROID_PAGE_TEXTS.pt), ...Object.values(ANDROID_UPDATE_TEXTS.pt)]) {
      expect({ text, brazilian: brazilian.test(text) }).toEqual({ text, brazilian: false });
    }
  });

  it("speaks to the member with ты in Russian, like the running and billing texts", () => {
    const formal = /(?<![\p{L}])(вы|вас|вам|вами|ваш\p{L}*)(?![\p{L}])/iu;
    for (const text of [...Object.values(ANDROID_PAGE_TEXTS.ru), ...Object.values(ANDROID_UPDATE_TEXTS.ru)]) {
      expect({ text, formal: formal.test(text) }).toEqual({ text, formal: false });
    }
  });

  it("falls back to French for a language the site does not have, and fills the placeholders", () => {
    expect(androidPageTexts("de")).toBe(ANDROID_PAGE_TEXTS.fr);
    expect(androidUpdateTexts("ar")).toBe(ANDROID_UPDATE_TEXTS.ar);
    expect(fillText(ANDROID_UPDATE_TEXTS.fr.installed_version, { version: "1.2.0 (7)" })).toBe("Version installée : 1.2.0 (7)");
    expect(fillText("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
});
