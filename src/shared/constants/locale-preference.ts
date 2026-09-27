import { locales, type Locale } from "locales/types";

/** SahaFit speaks French unless the visitor picks another language: the browser's language is never used. */
export const DEFAULT_LOCALE: Locale = "fr";

/** Set only by the language selector, so an automatic guess can never pass for a choice. */
export const LOCALE_CHOICE_COOKIE = "sahafit-locale";

export function preferredLocale(choice: string | undefined | null): Locale {
  return choice && (locales as readonly string[]).includes(choice) ? (choice as Locale) : DEFAULT_LOCALE;
}
