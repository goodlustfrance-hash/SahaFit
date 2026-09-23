export const locales = ["en", "fr", "es", "zh-CN", "ru", "pt", "ar"] as const;
/** Languages written right to left */
export const rtlLocales: readonly string[] = ["ar"];
export type Locale = (typeof locales)[number];
