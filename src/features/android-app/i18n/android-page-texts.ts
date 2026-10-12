import { androidPageZhCn } from "./android-page.zh-CN";
import { androidPageRu } from "./android-page.ru";
import { androidPagePt } from "./android-page.pt";
import { androidPageFr } from "./android-page.fr";
import { androidPageEs } from "./android-page.es";
import { androidPageEn } from "./android-page.en";
import { androidPageAr } from "./android-page.ar";

import type { Locale } from "locales/types";
import type { AndroidPageTexts } from "./android-page.fr";

import { preferredLocale } from "@/shared/constants/locale-preference";

/**
 * The download page's texts by language. Kept out of the site's locale files: the page is rendered on the server, so
 * only the few texts given to its client parts reach the browser.
 */
export const ANDROID_PAGE_TEXTS: Record<Locale, AndroidPageTexts> = {
  fr: androidPageFr,
  en: androidPageEn,
  es: androidPageEs,
  pt: androidPagePt,
  ru: androidPageRu,
  "zh-CN": androidPageZhCn,
  ar: androidPageAr,
};

/** The page's texts in `locale`, French for a locale the site does not have. */
export function androidPageTexts(locale: string): AndroidPageTexts {
  return ANDROID_PAGE_TEXTS[preferredLocale(locale)];
}
