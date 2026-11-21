import { appHomeZhCn } from "./app-home.zh-CN";
import { appHomeRu } from "./app-home.ru";
import { appHomePt } from "./app-home.pt";
import { appHomeFr } from "./app-home.fr";
import { appHomeEs } from "./app-home.es";
import { appHomeEn } from "./app-home.en";
import { appHomeAr } from "./app-home.ar";

import type { Locale } from "locales/types";
import type { AppHomeTexts } from "./app-home.fr";

import { preferredLocale } from "@/shared/constants/locale-preference";

/**
 * The texts of the store apps' own screens by language. Kept out of the site's locale files: these screens are
 * rendered on the server for the apps only, so a browser never downloads them.
 */
export const APP_HOME_TEXTS: Record<Locale, AppHomeTexts> = {
  fr: appHomeFr,
  en: appHomeEn,
  es: appHomeEs,
  pt: appHomePt,
  ru: appHomeRu,
  "zh-CN": appHomeZhCn,
  ar: appHomeAr,
};

/** The texts in `locale`, French for a locale the site does not have. */
export function appHomeTexts(locale: string): AppHomeTexts {
  return APP_HOME_TEXTS[preferredLocale(locale)];
}
