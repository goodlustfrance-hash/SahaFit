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

  it("names every signal kind and severity", () => {
    for (const kind of AI_SIGNAL_KINDS) expect(coachAlertsEn).toHaveProperty(`kind_${kind}`);
    for (const severity of AI_SIGNAL_SEVERITIES) expect(coachAlertsEn).toHaveProperty(`severity_${severity}`);
  });
});
