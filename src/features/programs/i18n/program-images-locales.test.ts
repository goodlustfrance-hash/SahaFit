import { describe, expect, it } from "vitest";
import { locales } from "locales/types";

import { PROGRAM_IMAGES_TEXTS, programImagesText } from "./program-images-texts";

describe("program_images namespace", () => {
  it("gives every language the French keys, really translated, without em dash", () => {
    expect(Object.keys(PROGRAM_IMAGES_TEXTS).sort()).toEqual([...locales].sort());
    for (const [locale, messages] of Object.entries(PROGRAM_IMAGES_TEXTS)) {
      expect({ locale, keys: Object.keys(messages).sort() }).toEqual({ locale, keys: Object.keys(PROGRAM_IMAGES_TEXTS.fr).sort() });
      for (const [key, text] of Object.entries(messages)) {
        expect({ locale, key, empty: text.trim() === "" }).toEqual({ locale, key, empty: false });
        expect({ locale, key, emDash: text.includes("—") }).toEqual({ locale, key, emDash: false });
        if (locale !== "en") {
          const english = (PROGRAM_IMAGES_TEXTS.en as Record<string, string>)[key];
          expect({ locale, key, copied: text === english }).toEqual({ locale, key, copied: false });
        }
      }
    }
  });

  it("says « tu » in French and addresses the member formally in Portuguese, like the word filter's refusals", () => {
    for (const text of Object.values(PROGRAM_IMAGES_TEXTS.fr)) expect(text).not.toMatch(/\b(vous|votre|vos)\b/i);
    for (const text of Object.values(PROGRAM_IMAGES_TEXTS.pt)) expect(text).not.toMatch(/\b(tu|teu|tua)\b|\w-te\b/i);
  });

  it("falls back to French for a language the site does not have", () => {
    expect(programImagesText("de", "not_hosted")).toBe(PROGRAM_IMAGES_TEXTS.fr.not_hosted);
    expect(programImagesText("ar", "not_hosted")).toBe(PROGRAM_IMAGES_TEXTS.ar.not_hosted);
  });
});
