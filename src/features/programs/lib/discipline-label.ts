import type { TFunction } from "locales/client";

import { GENERATOR_DISCIPLINES } from "@/features/program-generator/model/build-program-plan";

export type Discipline = (typeof GENERATOR_DISCIPLINES)[number];

/** Whether a program category is one of the disciplines (not "custom" nor an older free-text category). */
export const isDiscipline = (category: string | null | undefined): category is Discipline =>
  (GENERATOR_DISCIPLINES as readonly string[]).includes(category ?? "");

/** The name of a program's discipline in the page language, null for "custom" and older free-text categories. */
export function disciplineLabel(category: string | null | undefined, t: TFunction): string | null {
  return isDiscipline(category) ? t(`fitness_profile.discipline_${category}`) : null;
}
