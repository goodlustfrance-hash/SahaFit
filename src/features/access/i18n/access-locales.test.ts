import { describe, expect, it } from "vitest";

import { accessZhCn } from "./access.zh-CN";
import { accessRu } from "./access.ru";
import { accessPt } from "./access.pt";
import { accessFr } from "./access.fr";
import { accessEs } from "./access.es";
import { accessEn } from "./access.en";
import { accessAr } from "./access.ar";

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

const OTHERS = { fr: accessFr, es: accessEs, pt: accessPt, ru: accessRu, "zh-CN": accessZhCn, ar: accessAr };

describe("access namespace", () => {
  it("gives every language the English keys, with the same placeholders and no empty message", () => {
    const english = Object.entries(accessEn);
    for (const [locale, messages] of Object.entries(OTHERS)) {
      expect({ locale, keys: Object.keys(messages).sort() }).toEqual({ locale, keys: Object.keys(accessEn).sort() });
      for (const [key, text] of english) {
        const translated = (messages as Record<string, string>)[key];
        expect({ locale, key, empty: translated.trim() === "" }).toEqual({ locale, key, empty: false });
        expect({ locale, key, placeholders: placeholders(translated) }).toEqual({ locale, key, placeholders: placeholders(text) });
      }
    }
  });

  it("tells a visitor how many exercises the custom workout keeps", () => {
    expect(placeholders(accessEn.guest_lock_text)).toEqual(["limit"]);
  });

  it("never promises running with a free account: recording a run is Premium", () => {
    const running = /running|course|corrida|бег|跑步|جري/i;
    for (const [locale, messages] of Object.entries({ en: accessEn, ...OTHERS })) {
      for (const text of [messages.members_text, messages.guest_lock_text]) {
        expect({ locale, text, running: running.test(text) }).toEqual({ locale, text, running: false });
      }
    }
  });

  it("offers a free account, not a subscription: the lock's button creates an account", () => {
    const subscribe = /subscr|abonn|suscr|подпиш|订阅|اشترك/i;
    for (const [locale, messages] of Object.entries({ en: accessEn, ...OTHERS })) {
      expect({ locale, title: subscribe.test(messages.guest_lock_title) }).toEqual({ locale, title: false });
    }
  });
});
