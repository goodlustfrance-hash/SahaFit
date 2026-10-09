import { describe, expect, it } from "vitest";

import { NOTIFICATION_TEXT_PLACEHOLDERS } from "../ui/bell-view";
import { NOTIFICATION_KINDS } from "../model/notification-kinds";
import { notificationsZhCn } from "./notifications.zh-CN";
import { notificationsRu } from "./notifications.ru";
import { notificationsPt } from "./notifications.pt";
import { notificationsFr } from "./notifications.fr";
import { notificationsEs } from "./notifications.es";
import { notificationsEn } from "./notifications.en";
import { notificationsAr } from "./notifications.ar";

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

const ALL = { fr: notificationsFr, en: notificationsEn, es: notificationsEs, pt: notificationsPt, ru: notificationsRu, "zh-CN": notificationsZhCn, ar: notificationsAr };

describe("notifications namespace", () => {
  it("gives every language the French keys, with the same placeholders and no empty message", () => {
    const french = Object.entries(notificationsFr);
    for (const [locale, messages] of Object.entries(ALL)) {
      expect({ locale, keys: Object.keys(messages).sort() }).toEqual({ locale, keys: Object.keys(notificationsFr).sort() });
      for (const [key, text] of french) {
        const translated = (messages as Record<string, string>)[key] ?? "";
        expect({ locale, key, empty: translated.trim() === "" }).toEqual({ locale, key, empty: false });
        expect({ locale, key, placeholders: placeholders(translated) }).toEqual({ locale, key, placeholders: placeholders(text) });
      }
    }
  });

  it("writes a sentence for every notification kind with the names the bell gives it", () => {
    for (const kind of NOTIFICATION_KINDS) {
      for (const [locale, messages] of Object.entries(ALL)) {
        const text = (messages as Record<string, string>)[`kind_${kind}`] ?? "";
        const expected = [...NOTIFICATION_TEXT_PLACEHOLDERS[kind]].sort();
        expect({ locale, kind, placeholders: placeholders(text) }).toEqual({ locale, kind, placeholders: expected });
      }
    }
  });

  it("has no em dash on screen", () => {
    for (const [locale, messages] of Object.entries(ALL)) {
      for (const [key, text] of Object.entries(messages)) expect({ locale, key, dash: text.includes("—") }).toEqual({ locale, key, dash: false });
    }
  });
});
