import type { Locale } from "locales/types";

import { preferredLocale } from "@/shared/constants/locale-preference";
import { SiteConfig } from "@/shared/config/site-config";

/**
 * What a save refused by the word filter (objectionable-text.ts) tells the coach, kept apart from the word list so that
 * the browser gets these sentences and never the list. Safe actions throw the code (their serverError); the program
 * editing functions return OBJECTIONABLE_TEXT_REJECTION instead, since the message of an error thrown by a server
 * function does not reach the browser in production.
 */

/** A text the coach typed (a title, a description, a note) */
export const OBJECTIONABLE_TEXT = "OBJECTIONABLE_TEXT";
/** The coach's name, shown to their clients next to their programs */
export const OBJECTIONABLE_NAME = "OBJECTIONABLE_NAME";

export type ObjectionableCode = typeof OBJECTIONABLE_TEXT | typeof OBJECTIONABLE_NAME;

export const OBJECTIONABLE_TEXT_REJECTION = { rejected: OBJECTIONABLE_TEXT } as const;
export type ObjectionableTextRejection = typeof OBJECTIONABLE_TEXT_REJECTION;

export function isObjectionableTextRejection(value: unknown): value is ObjectionableTextRejection {
  return typeof value === "object" && value !== null && (value as { rejected?: unknown }).rejected === OBJECTIONABLE_TEXT;
}

export const OBJECTIONABLE_MESSAGES: Record<ObjectionableCode, Record<Locale, string>> = {
  OBJECTIONABLE_TEXT: {
    fr: "Ce texte contient un mot qui n'est pas accepté sur SahaFit. Modifie-le pour enregistrer.",
    en: "This text contains a word that is not allowed on SahaFit. Change it to save.",
    es: "Este texto contiene una palabra que no se acepta en SahaFit. Cámbiala para guardar.",
    pt: "Este texto contém uma palavra que não é aceite no SahaFit. Altere-a para guardar.",
    ru: "В тексте есть слово, которое запрещено в SahaFit. Измените его, чтобы сохранить.",
    "zh-CN": "文本中含有 SahaFit 不允许使用的词语。请修改后再保存。",
    ar: "يحتوي هذا النص على كلمة غير مسموح بها في SahaFit. عدّلها لتتمكن من الحفظ.",
  },
  OBJECTIONABLE_NAME: {
    fr: "Ton nom affiché contient un mot qui n'est pas accepté sur SahaFit. Écris-nous à {email} pour le changer.",
    en: "Your display name contains a word that is not allowed on SahaFit. Write to us at {email} to change it.",
    es: "Tu nombre visible contiene una palabra que no se acepta en SahaFit. Escríbenos a {email} para cambiarlo.",
    pt: "O seu nome visível contém uma palavra que não é aceite no SahaFit. Escreva-nos para {email} para o alterar.",
    ru: "Ваше имя содержит слово, которое запрещено в SahaFit. Напишите нам на {email}, чтобы его изменить.",
    "zh-CN": "你的显示名称含有 SahaFit 不允许使用的词语。请发邮件至 {email} 修改。",
    ar: "يحتوي اسمك الظاهر على كلمة غير مسموح بها في SahaFit. راسلنا على {email} لتغييره.",
  },
};

/** The sentence of a refusal in the page's language (French for a language the app does not have). */
export function objectionableMessage(code: ObjectionableCode, locale: string): string {
  return OBJECTIONABLE_MESSAGES[code][preferredLocale(locale)].replace("{email}", SiteConfig.email.contact);
}

/** The sentence to show when a program editing function refused the save, or null when it saved. */
export function rejectionMessage(result: unknown, locale: string): string | null {
  return isObjectionableTextRejection(result) ? objectionableMessage(OBJECTIONABLE_TEXT, locale) : null;
}

/** The refusal behind a safe action's server error, or null when the error is another one. */
export function objectionableCodeOf(serverError: string | undefined | null): ObjectionableCode | null {
  return serverError === OBJECTIONABLE_TEXT || serverError === OBJECTIONABLE_NAME ? serverError : null;
}
