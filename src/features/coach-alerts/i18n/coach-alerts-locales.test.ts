import { describe, expect, it } from "vitest";

import { coachAlertsZhCn } from "./coach-alerts.zh-CN";
import { coachAlertsRu } from "./coach-alerts.ru";
import { coachAlertsPt } from "./coach-alerts.pt";
import { coachAlertsFr } from "./coach-alerts.fr";
import { coachAlertsEs } from "./coach-alerts.es";
import { coachAlertsEn } from "./coach-alerts.en";
import { coachAlertsAr } from "./coach-alerts.ar";

import { AI_SIGNAL_KINDS, AI_SIGNAL_SEVERITIES } from "@/features/ai-coach/model/signals";

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

const OTHERS = { fr: coachAlertsFr, es: coachAlertsEs, pt: coachAlertsPt, ru: coachAlertsRu, "zh-CN": coachAlertsZhCn, ar: coachAlertsAr };

describe("coach_alerts namespace", () => {
  it("gives every language the English keys, with the same placeholders and no empty message", () => {
    const english = Object.entries(coachAlertsEn);
    for (const [locale, messages] of Object.entries(OTHERS)) {
      expect({ locale, keys: Object.keys(messages).sort() }).toEqual({ locale, keys: Object.keys(coachAlertsEn).sort() });
      for (const [key, text] of english) {
        const translated = (messages as Record<string, string>)[key] ?? "";
        expect({ locale, key, empty: translated.trim() === "" }).toEqual({ locale, key, empty: false });
        expect({ locale, key, placeholders: placeholders(translated) }).toEqual({ locale, key, placeholders: placeholders(text) });
      }
    }
  });

  it("explains in every language why the Android app's notifications cannot work, with the code and a retry", () => {
    const keys = ["push_unavailable_app", "push_unavailable_network", "push_unavailable_server", "push_unavailable_phone", "push_code", "push_retry"] as const;
    for (const [locale, messages] of Object.entries({ en: coachAlertsEn, ...OTHERS })) {
      for (const key of keys) expect({ locale, key, present: Boolean(messages[key]?.trim()) }).toEqual({ locale, key, present: true });
      expect({ locale, placeholders: placeholders(messages.push_code) }).toEqual({ locale, placeholders: ["code"] });
      expect({ locale, link: messages.push_unavailable_app.includes("saha-fit.com/android") }).toEqual({ locale, link: true });
    }
    // French typography: a non-breaking space (U+00A0) before ":", as in the rest of the file
    expect(coachAlertsFr.push_unavailable_app).toBe("Cette version de l'app ne reçoit pas les notifications\u00a0: mets-la à jour depuis saha-fit.com/android.");
    expect(coachAlertsFr.push_unavailable_network).toBe("Pas de connexion à SahaFit. Vérifie ton réseau puis réessaie.");
    expect(coachAlertsFr.push_unavailable_server).toBe("Les notifications ne sont pas encore prêtes sur SahaFit. Réessaie dans quelques minutes.");
    expect(coachAlertsFr.push_code).toBe("Code\u00a0: {code}");
    for (const key of keys) expect(coachAlertsFr[key], key).not.toMatch(/ :/);
    // "tu" in French, "ты" in Russian
    for (const key of keys) expect(coachAlertsFr[key]).not.toMatch(/\b(vous|votre|vos)\b/i);
    const formalRussian = /(^|[^а-яё])(вы|вас|вам|ваш[а-яё]*|попробуйте|обновите|повторите)(?![а-яё])/i;
    for (const key of keys) expect(coachAlertsRu[key]).not.toMatch(formalRussian);
  });

  it("names every signal kind and severity", () => {
    for (const kind of AI_SIGNAL_KINDS) expect(coachAlertsEn).toHaveProperty(`kind_${kind}`);
    for (const severity of AI_SIGNAL_SEVERITIES) expect(coachAlertsEn).toHaveProperty(`severity_${severity}`);
  });
});
