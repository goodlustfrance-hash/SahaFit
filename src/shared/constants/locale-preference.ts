import { locales, type Locale } from "locales/types";

import { storeAppFromUserAgent } from "@/shared/lib/native/store-app";

/**
 * SahaFit speaks French unless the visitor picks another language: the website never uses the browser's language. The
 * store apps are the exception (the owner's decision): without a choice, they open in the phone's language.
 */
export const DEFAULT_LOCALE: Locale = "fr";

/** Set only by the language selector, so an automatic guess can never pass for a choice. */
export const LOCALE_CHOICE_COOKIE = "sahafit-locale";

export function preferredLocale(choice: string | undefined | null): Locale {
  return choice && (locales as readonly string[]).includes(choice) ? (choice as Locale) : DEFAULT_LOCALE;
}

const LANGUAGES: Record<string, Locale> = { fr: "fr", en: "en", es: "es", pt: "pt", ru: "ru", ar: "ar" };
const TRADITIONAL_CHINESE_REGIONS = ["tw", "hk", "mo"];

/** The app's language for one language tag ("pt-BR" -> pt, "zh-Hans-CN" -> zh-CN), null when it has none. */
function supportedLocale(tag: string): Locale | null {
  const [language, ...subtags] = tag.toLowerCase().replace(/_/g, "-").split("-");
  if (language !== "zh") return LANGUAGES[language] ?? null;
  // Only Simplified Chinese is translated: the script decides when it is given, else the region (Taiwan, Hong Kong
  // and Macau write Traditional Chinese)
  if (subtags.includes("hant")) return null;
  if (subtags.includes("hans")) return "zh-CN";
  return subtags.some((subtag) => TRADITIONAL_CHINESE_REGIONS.includes(subtag)) ? null : "zh-CN";
}

/** The first of the app's languages in an Accept-Language header, in the visitor's order of preference; null if none. */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale | null {
  if (!header) return null;
  const ranked = header
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.split(";").map((piece) => piece.trim());
      const q = params.find((param) => param.startsWith("q="));
      const quality = q === undefined ? 1 : Number(q.slice(2));
      return { tag, quality: Number.isFinite(quality) ? quality : 0, index };
    })
    // "q=0" means "not this one"
    .filter(({ tag, quality }) => tag && quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index);
  for (const { tag } of ranked) {
    const locale = supportedLocale(tag);
    if (locale) return locale;
  }
  return null;
}

/**
 * The language of a store app visitor who picked none in the selector: the phone's, which the web view sends as
 * Accept-Language. Null on the website (a browser's language is never used) and when the phone speaks none of the app's
 * languages.
 */
export function storeAppLocale(userAgent: string | null | undefined, acceptLanguage: string | null | undefined): Locale | null {
  return storeAppFromUserAgent(userAgent) ? localeFromAcceptLanguage(acceptLanguage) : null;
}
