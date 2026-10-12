import { androidUpdateZhCn } from "./android-update.zh-CN";
import { androidUpdateRu } from "./android-update.ru";
import { androidUpdatePt } from "./android-update.pt";
import { androidUpdateFr } from "./android-update.fr";
import { androidUpdateEs } from "./android-update.es";
import { androidUpdateEn } from "./android-update.en";
import { androidUpdateAr } from "./android-update.ar";

import type { Locale } from "locales/types";
import type { AndroidUpdateTexts } from "./android-update.fr";

import { preferredLocale } from "@/shared/constants/locale-preference";

/**
 * The Android texts of the browser by language. Kept out of the site's locale files: only the parts that need them load
 * them (the update banner in the Android app, the recommendation on Android browsers), never the website's other pages.
 */
export const ANDROID_UPDATE_TEXTS: Record<Locale, AndroidUpdateTexts> = {
  fr: androidUpdateFr,
  en: androidUpdateEn,
  es: androidUpdateEs,
  pt: androidUpdatePt,
  ru: androidUpdateRu,
  "zh-CN": androidUpdateZhCn,
  ar: androidUpdateAr,
};

/** The texts in `locale`, French for a locale the site does not have. */
export function androidUpdateTexts(locale: string): AndroidUpdateTexts {
  return ANDROID_UPDATE_TEXTS[preferredLocale(locale)];
}
