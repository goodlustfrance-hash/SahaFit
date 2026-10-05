import { Locale } from "locales/types";
import { TFunction } from "locales/client";

import { ProgramDetail } from "../actions/get-program-by-slug.action";
import { getProgramTitle } from "./translations-mapper";
import { disciplineLabel } from "./discipline-label";

import { ATTRIBUTE_VALUE_TRANSLATION_KEYS } from "@/shared/lib/attribute-value-translation";
import { getLocalizedMetadata } from "@/shared/config/localized-metadata";


export function generateProgramSEOKeywords(program: ProgramDetail, locale: Locale, t: TFunction): string[] {
  const baseData = getLocalizedMetadata(locale);
  const localizedTitle = getProgramTitle(program, locale);
  const levelTranslation = t(`levels.${program.level}` as keyof typeof t);
  // Words in the page language: the translated equipment and discipline, never their keys ("muay_thai", "BODY_ONLY")
  const equipmentTranslations = program.equipment.map((eq) => t(ATTRIBUTE_VALUE_TRANSLATION_KEYS[eq] as keyof typeof t));
  const discipline = disciplineLabel(program.category, t);

  return [
    ...baseData.keywords,
    localizedTitle.toLowerCase(),
    levelTranslation.toLowerCase(),
    ...(discipline ? [discipline.toLowerCase()] : []),
    ...equipmentTranslations.map((eq) => eq.toLowerCase()),
    locale === "en"
      ? "workout program"
      : locale === "es"
        ? "programa de entrenamiento"
        : locale === "pt"
          ? "programa de treino"
          : locale === "ru"
            ? "программа тренировок"
            : locale === "zh-CN"
              ? "训练计划"
              : locale === "ar"
                ? "برنامج تدريبي"
                : "programme d'entraînement",
  ];
}
