/**
 * Exercise texts in every language of the app. The database holds French (name, description) and English (nameEn,
 * descriptionEn); the other languages come from data/exercise-i18n/, keyed by the English name:
 * - names/<locale>.json: { [English name]: name }, small, loaded by the browser for the lists;
 * - instructions/<locale>.json: { [English name]: steps }, read by the server (GET /api/exercises/instructions).
 * An exercise that is not in these files (created later in Admin) shows in English.
 */
export const TRANSLATED_EXERCISE_LOCALES = ["es", "pt", "ru", "zh-CN", "ar"] as const;
export type TranslatedExerciseLocale = (typeof TRANSLATED_EXERCISE_LOCALES)[number];

/** English name → name in one language. */
export type ExerciseNames = Record<string, string>;
/** English name → instruction steps in one language. */
export type ExerciseInstructions = Record<string, string[]>;

export interface NamedExercise {
  name: string;
  nameEn?: string | null;
}

export function isTranslatedExerciseLocale(locale: string | null | undefined): locale is TranslatedExerciseLocale {
  return (TRANSLATED_EXERCISE_LOCALES as readonly string[]).includes(locale ?? "");
}

/** Own keys only: an exercise called "constructor" must not read Object.prototype. */
export function translationOf<T>(table: Record<string, T> | null | undefined, englishName: string | null | undefined): T | undefined {
  if (!table || !englishName || !Object.prototype.hasOwnProperty.call(table, englishName)) return undefined;
  return table[englishName];
}

/** Name shown to the user: French, English, or the translation (English until the names are loaded, or if missing). */
export function exerciseName(exercise: NamedExercise, locale: string, names?: ExerciseNames | null): string {
  if (locale === "fr") return exercise.name;
  const english = exercise.nameEn || exercise.name;
  if (!isTranslatedExerciseLocale(locale)) return english;
  return translationOf(names, exercise.nameEn) || english;
}

/** HTML description kept in the database for French and English (the other languages use the translated steps). */
export function exerciseDescriptionHtml(
  exercise: { description?: string | null; descriptionEn?: string | null },
  locale: string,
): string | null {
  return (locale === "fr" ? exercise.description : exercise.descriptionEn || exercise.description) || null;
}

/** Introduction (only some exercises have one): French, else English. */
export function exerciseIntroductionHtml(
  exercise: { introduction?: string | null; introductionEn?: string | null },
  locale: string,
): string | null {
  return (locale === "fr" ? exercise.introduction : exercise.introductionEn || exercise.introduction) || null;
}
