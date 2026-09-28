import { describe, expect, it } from "vitest";

import { exerciseDescriptionHtml, exerciseName, isTranslatedExerciseLocale, translationOf } from "./exercise-i18n";

const squat = { name: "Squat à la barre", nameEn: "Barbell Squat", description: "<p>FR</p>", descriptionEn: "<p>EN</p>" };
const names = { "Barbell Squat": "Sentadilla con barra" };

describe("exercise translations", () => {
  it("knows which languages come from the translation files", () => {
    expect(["es", "pt", "ru", "zh-CN", "ar"].every(isTranslatedExerciseLocale)).toBe(true);
    expect(isTranslatedExerciseLocale("fr")).toBe(false);
    expect(isTranslatedExerciseLocale("en")).toBe(false);
    expect(isTranslatedExerciseLocale(null)).toBe(false);
  });

  it("names an exercise in the user's language, English until the names are loaded or when missing", () => {
    expect(exerciseName(squat, "fr", names)).toBe("Squat à la barre");
    expect(exerciseName(squat, "en", names)).toBe("Barbell Squat");
    expect(exerciseName(squat, "es", names)).toBe("Sentadilla con barra");
    expect(exerciseName(squat, "es", null)).toBe("Barbell Squat");
    expect(exerciseName(squat, "ru", {})).toBe("Barbell Squat");
    expect(exerciseName({ name: "Gainage", nameEn: null }, "ar", names)).toBe("Gainage");
  });

  it("never reads inherited keys", () => {
    expect(translationOf(names, "constructor")).toBeUndefined();
    expect(exerciseName({ name: "x", nameEn: "toString" }, "pt", names)).toBe("toString");
  });

  it("keeps the stored HTML description for French and English", () => {
    expect(exerciseDescriptionHtml(squat, "fr")).toBe("<p>FR</p>");
    expect(exerciseDescriptionHtml(squat, "en")).toBe("<p>EN</p>");
    expect(exerciseDescriptionHtml({ description: "<p>FR</p>", descriptionEn: null }, "zh-CN")).toBe("<p>FR</p>");
    expect(exerciseDescriptionHtml({ description: "", descriptionEn: "" }, "en")).toBeNull();
  });
});

describe("exercise translation files", () => {
  it("give every translated exercise a name, and non-empty steps when it has instructions", async () => {
    const { loadExerciseNames, loadExerciseInstructions } = await import("./exercise-i18n.server");
    const { TRANSLATED_EXERCISE_LOCALES } = await import("./exercise-i18n");
    for (const locale of TRANSLATED_EXERCISE_LOCALES) {
      const names = await loadExerciseNames(locale);
      for (const [english, name] of Object.entries(names)) {
        expect({ locale, english, name: name.trim().length > 0 }).toEqual({ locale, english, name: true });
        const steps = (await loadExerciseInstructions(locale, english)) ?? [];
        expect({ locale, english, steps: steps.every((step) => step.trim().length > 0) }).toEqual({ locale, english, steps: true });
      }
    }
    // 967 exercises × 5 languages: about 2 s alone, more while the whole suite runs in parallel
  }, 30_000);
});
