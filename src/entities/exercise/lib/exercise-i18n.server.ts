import { translationOf } from "./exercise-i18n";

import type { ExerciseInstructions, ExerciseNames, TranslatedExerciseLocale } from "./exercise-i18n";

/**
 * Server side of the exercise translations (see exercise-i18n.ts). Static imports, one per language, so that the files
 * are bundled with the functions that read them; each one is loaded once per server instance.
 */
const NAMES: Record<TranslatedExerciseLocale, () => Promise<{ default: ExerciseNames }>> = {
  es: () => import("../../../../data/exercise-i18n/names/es.json"),
  pt: () => import("../../../../data/exercise-i18n/names/pt.json"),
  ru: () => import("../../../../data/exercise-i18n/names/ru.json"),
  "zh-CN": () => import("../../../../data/exercise-i18n/names/zh-CN.json"),
  ar: () => import("../../../../data/exercise-i18n/names/ar.json"),
};

const INSTRUCTIONS: Record<TranslatedExerciseLocale, () => Promise<{ default: ExerciseInstructions }>> = {
  es: () => import("../../../../data/exercise-i18n/instructions/es.json"),
  pt: () => import("../../../../data/exercise-i18n/instructions/pt.json"),
  ru: () => import("../../../../data/exercise-i18n/instructions/ru.json"),
  "zh-CN": () => import("../../../../data/exercise-i18n/instructions/zh-CN.json"),
  ar: () => import("../../../../data/exercise-i18n/instructions/ar.json"),
};

export async function loadExerciseNames(locale: TranslatedExerciseLocale): Promise<ExerciseNames> {
  return (await NAMES[locale]()).default;
}

/** Translated steps of one exercise, or null when it has none in that language. */
export async function loadExerciseInstructions(locale: TranslatedExerciseLocale, englishName: string): Promise<string[] | null> {
  const steps = translationOf((await INSTRUCTIONS[locale]()).default, englishName);
  return Array.isArray(steps) && steps.length > 0 ? steps : null;
}
