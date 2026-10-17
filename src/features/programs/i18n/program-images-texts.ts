import { programImagesZhCn } from "./program-images.zh-CN";
import { programImagesRu } from "./program-images.ru";
import { programImagesPt } from "./program-images.pt";
import { programImagesFr } from "./program-images.fr";
import { programImagesEs } from "./program-images.es";
import { programImagesEn } from "./program-images.en";
import { programImagesAr } from "./program-images.ar";

import type { Locale } from "locales/types";
import type { ProgramImagesTexts } from "./program-images.fr";

import { preferredLocale } from "@/shared/constants/locale-preference";

/**
 * The program editor's texts about pictures, by language. Kept out of the site's locale files, like the word filter's
 * refusals (coach/model/objectionable-text-messages.ts) that the same editor shows.
 */
export const PROGRAM_IMAGES_TEXTS: Record<Locale, ProgramImagesTexts> = {
  fr: programImagesFr,
  en: programImagesEn,
  es: programImagesEs,
  pt: programImagesPt,
  ru: programImagesRu,
  "zh-CN": programImagesZhCn,
  ar: programImagesAr,
};

/** A text in `locale`, French for a locale the site does not have. */
export function programImagesText(locale: string, key: keyof ProgramImagesTexts): string {
  return PROGRAM_IMAGES_TEXTS[preferredLocale(locale)][key];
}
