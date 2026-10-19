import { iphonePageZhCn } from "./iphone-page.zh-CN";
import { iphonePageRu } from "./iphone-page.ru";
import { iphonePagePt } from "./iphone-page.pt";
import { iphonePageFr } from "./iphone-page.fr";
import { iphonePageEs } from "./iphone-page.es";
import { iphonePageEn } from "./iphone-page.en";
import { iphonePageAr } from "./iphone-page.ar";

import type { Locale } from "locales/types";
import type { IphonePageTexts } from "./iphone-page.fr";

import { preferredLocale } from "@/shared/constants/locale-preference";

/**
 * The iPhone page's texts by language. Kept out of the site's locale files, like the Android page's: the page is
 * rendered on the server, so only the few texts given to its client part reach the browser.
 */
export const IPHONE_PAGE_TEXTS: Record<Locale, IphonePageTexts> = {
  fr: iphonePageFr,
  en: iphonePageEn,
  es: iphonePageEs,
  pt: iphonePagePt,
  ru: iphonePageRu,
  "zh-CN": iphonePageZhCn,
  ar: iphonePageAr,
};

/** The page's texts in `locale`, French for a locale the site does not have. */
export function iphonePageTexts(locale: string): IphonePageTexts {
  return IPHONE_PAGE_TEXTS[preferredLocale(locale)];
}
