import { describe, expect, it } from "vitest";

import { runningZhCn } from "./running.zh-CN";
import { runningRu } from "./running.ru";
import { runningPt } from "./running.pt";
import { runningFr } from "./running.fr";
import { runningEs } from "./running.es";
import { runningEn } from "./running.en";
import { runningAr } from "./running.ar";
import { runningHistoryFr } from "./running-history.fr";

import { ANDROID_PAGE_TEXTS } from "@/features/android-app/i18n/android-page-texts";

/** Flattened keys ("setup.prepare_gps", "intervals.phase_count#one") of a nested locale object. */
function flatKeys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) => flatKeys(child, prefix ? `${prefix}.${key}` : key));
}

/** "{n}", "{count}"... used by a message. */
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

function flatEntries(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => flatEntries(child, prefix ? `${prefix}.${key}` : key));
}

describe("running i18n namespace", () => {
  it("has exactly the same keys in English and French", () => {
    expect(flatKeys(runningFr).sort()).toEqual(flatKeys(runningEn).sort());
  });

  it("uses the same placeholders in both languages", () => {
    const french = new Map(flatEntries(runningFr));
    for (const [key, english] of flatEntries(runningEn)) {
      expect({ key, placeholders: placeholders(french.get(key) ?? "") }).toEqual({ key, placeholders: placeholders(english) });
    }
  });

  it("never leaves an empty message", () => {
    for (const [key, text] of [...flatEntries(runningEn), ...flatEntries(runningFr)]) expect({ key, empty: text.trim() === "" }).toEqual({ key, empty: false });
  });

  it("keeps the exact wording of the French web notice, which speaks of the browser and never of an app the member lacks", () => {
    expect(runningFr.web_notice).toBe(
      "Pour un suivi fiable dans le navigateur, garde SahaFit visible et l'écran allumé. " +
        "Le verrouillage du téléphone ou le passage à une autre application peut interrompre l'enregistrement du parcours.",
    );
    expect(runningFr.web_notice).not.toMatch(/version web/i);
    expect(runningFr.live.steps_motion).toBe("Pas estimés par les mouvements du téléphone");
  });

  it("gives the black screen, the interruption and the Chrome checklist the validated French wording (tu)", () => {
    expect(runningFr.interruption.notification_title).toBe("Ta course n'est plus suivie : reviens dans SahaFit");
    expect(runningFr.black_screen.hint).toBe("Maintiens pour déverrouiller");
    expect(runningFr.android_web.title).toBe("Pour une course bien suivie dans Chrome");
    expect(runningFr.android_web.ack).toBe("J'ai compris");
    expect(runningFr.android_web.app).toBe("Pour un GPS qui continue écran éteint : installe l'app SahaFit pour Android.");
    expect(runningFr.android_web.notify).toBe("Me prévenir si le suivi s'arrête");
    const added = [
      runningFr.web_notice_android,
      ...Object.values(runningFr.black_screen),
      ...Object.values(runningFr.interruption),
      ...Object.values(runningFr.android_web),
      ...Object.values(runningFr.notification_held),
    ];
    for (const text of added) expect({ text, vous: /\bvous\b|\bvotre\b|\bvos\b/i.test(text) }).toEqual({ text, vous: false });
  });

  it("names the phone's pedometer the same everywhere, in French with tu and a no-break space before : ; ? !", () => {
    expect(runningFr.pedometer.name).toBe("Podomètre du téléphone");
    expect(runningFr.live.steps_native).toBe("Podomètre du téléphone");
    expect(runningHistoryFr.reasons.steps_native).toBe("Podomètre du téléphone");
    expect(runningFr.app.steps_motion).toBe("Pas estimés par les mouvements du téléphone, écran allumé seulement");
    for (const text of [...Object.values(runningFr.pedometer), runningFr.app.steps_motion]) {
      expect({ text, vous: /\bvous\b|\bvotre\b|\bvos\b/i.test(text) }).toEqual({ text, vous: false });
      expect({ text, space: /[^\u00a0][:;?!]/.test(text) }).toEqual({ text, space: false });
    }
  });

  it("sends the iPhone runner to the global \"Fitness Tracking\" switch first, then SahaFit, in every language", () => {
    expect(runningFr.pedometer.denied_help_ios).toContain("Mouvements et forme\u00a0: active «\u00a0Suivi de la forme\u00a0», puis SahaFit.");
    expect(runningEn.pedometer.denied_help_ios).toContain("Motion & Fitness: turn on “Fitness Tracking”, then SahaFit.");
    const all = [runningFr, runningEn, runningEs, runningPt, runningRu, runningZhCn, runningAr];
    for (const texts of all) {
      // Two steps: the switch of the system, then the app (no "› SahaFit" straight after "Motion & Fitness")
      const help = texts.pedometer.denied_help_ios;
      expect({ help, steps: /SahaFit/.test(help) && !/› SahaFit/.test(help) }).toEqual({ help, steps: true });
    }
    expect(new Set(all.map((texts) => texts.pedometer.denied_help_ios)).size).toBe(all.length);
  });

  it("says in the app that the motion estimate counts with the screen on only, as a whole sentence", () => {
    expect(runningZhCn.app.steps_motion).toBe("根据手机运动估算的步数，仅在屏幕亮起时计数");
    for (const texts of [runningFr, runningEn, runningEs, runningPt, runningRu, runningZhCn, runningAr]) {
      expect(texts.app.steps_motion.startsWith(texts.live.steps_motion)).toBe(true);
    }
  });

  it("asks on the APK download page to allow the physical activity after the install (the pedometer), in every language", () => {
    const permission: Record<string, string> = {
      fr: "«\u00a0Activité physique\u00a0»\u00a0:",
      en: "“Physical activity”",
      es: "«Actividad física»",
      pt: "«Atividade física»",
      ru: "«Физическая активность»",
      "zh-CN": "“身体活动”",
      ar: "«النشاط البدني»",
    };
    for (const [locale, messages] of Object.entries(ANDROID_PAGE_TEXTS)) {
      expect({ locale, asks: messages.after_location_text.includes(permission[locale]) }).toEqual({ locale, asks: true });
    }
    // French typography: a no-break space before the colons of that text too
    expect(/[^\u00a0][:;?!]/.test(ANDROID_PAGE_TEXTS.fr.after_location_text)).toBe(false);
  });
});
