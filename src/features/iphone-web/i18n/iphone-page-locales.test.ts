import { describe, expect, it } from "vitest";

import { IPHONE_PAGE_TEXTS, iphonePageTexts } from "./iphone-page-texts";

describe("iphone_page texts", () => {
  it("gives every language the French keys, with no empty message", () => {
    for (const [locale, messages] of Object.entries(IPHONE_PAGE_TEXTS)) {
      expect({ locale, keys: Object.keys(messages).sort() }).toEqual({ locale, keys: Object.keys(IPHONE_PAGE_TEXTS.fr).sort() });
      for (const [key, text] of Object.entries(messages)) expect({ locale, key, empty: text.trim() === "" }).toEqual({ locale, key, empty: false });
    }
  });

  it("translates every language: no French sentence left in another one", () => {
    for (const [locale, messages] of Object.entries(IPHONE_PAGE_TEXTS)) {
      if (locale === "fr") continue;
      for (const [key, text] of Object.entries(messages)) {
        const french = (IPHONE_PAGE_TEXTS.fr as Record<string, string>)[key];
        if (french.length > 24) expect({ locale, key, same: text === french }).toEqual({ locale, key, same: false });
      }
    }
  });

  it("speaks to the member with tu in French, a non-breaking space inside « » and before : ! ? ;", () => {
    for (const text of Object.values(IPHONE_PAGE_TEXTS.fr)) {
      expect({ text, formal: /\b(vous|votre|vos)\b/i.test(text) }).toEqual({ text, formal: false });
      // Typography of the site: a quote mark or a high punctuation mark never starts a line alone
      expect({ text, breakable: /« | »| [:!?;]/.test(text) }).toEqual({ text, breakable: false });
    }
  });

  it("speaks European Portuguese, like the rest of the site (pt-PT), never Brazilian", () => {
    const brazilian = /(?<![\p{L}])(tela|arquivos?|baix(ar|e|ado|ados)|celular|você|configurações|usando|compartilhar)(?![\p{L}])/iu;
    for (const text of Object.values(IPHONE_PAGE_TEXTS.pt)) {
      expect({ text, brazilian: brazilian.test(text) }).toEqual({ text, brazilian: false });
    }
  });

  it("speaks to the member with ты in Russian, like the Android page", () => {
    const formal = /(?<![\p{L}])(вы|вас|вам|вами|ваш\p{L}*)(?![\p{L}])/iu;
    for (const text of Object.values(IPHONE_PAGE_TEXTS.ru)) expect({ text, formal: formal.test(text) }).toEqual({ text, formal: false });
  });

  it("quotes Safari's own buttons in each language", () => {
    const buttons: Record<string, RegExp[]> = {
      fr: [/«\u00a0Partager\u00a0»/, /«\u00a0Sur l'écran d'accueil\u00a0»/, /«\u00a0Ajouter\u00a0»/],
      en: [/“Share”/, /“Add to Home Screen”/, /“Add”/],
      es: [/«Compartir»/, /«Añadir a pantalla de inicio»/, /«Añadir»/],
      pt: [/«Partilhar»/, /«Adicionar ao ecrã principal»/, /«Adicionar»/],
      ru: [/«Поделиться»/, /«На экран „Домой“»/, /«Добавить»/],
      "zh-CN": [/“共享”/, /“添加到主屏幕”/, /“添加”/],
      ar: [/«مشاركة»/, /«إضافة إلى الشاشة الرئيسية»/, /«إضافة»/],
    };
    for (const [locale, expected] of Object.entries(buttons)) {
      const t = IPHONE_PAGE_TEXTS[locale as keyof typeof IPHONE_PAGE_TEXTS];
      const steps = [t.step_share_title, t.step_add_title, t.step_confirm_title];
      expected.forEach((button, index) => expect({ locale, step: steps[index] }).toEqual({ locale, step: expect.stringMatching(button) }));
    }
  });

  it("falls back to French for a language the site does not have", () => {
    expect(iphonePageTexts("de")).toBe(IPHONE_PAGE_TEXTS.fr);
    expect(iphonePageTexts("ar")).toBe(IPHONE_PAGE_TEXTS.ar);
  });
});
