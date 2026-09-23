import { describe, expect, it } from "vitest";

import { runningFr } from "./running.fr";
import { runningEn } from "./running.en";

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

  it("keeps the exact wording of the French web notice", () => {
    expect(runningFr.web_notice).toBe(
      "Pour un suivi fiable dans cette version web, garde SahaFit visible et l'écran allumé. " +
        "Le verrouillage du téléphone ou le passage à une autre application peut interrompre l'enregistrement du parcours.",
    );
    expect(runningFr.live.steps_motion).toBe("Pas estimés par les mouvements du téléphone");
  });
});
