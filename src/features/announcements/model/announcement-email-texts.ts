import { announcementKindLabel } from "./announcement";

import type { Locale } from "locales/types";
import type { AnnouncementKind } from "@prisma/client";

import { localizedPath } from "@/shared/lib/localized-path";
import { preferredLocale } from "@/shared/constants/locale-preference";

/**
 * Texts around an announcement in its e-mail (emails/AnnouncementEmail.tsx), in the member's language (the labels carry
 * their own punctuation: French puts a space before the colon, Chinese a full-width colon). The setting named in
 * `reason` is the profile's "Recevoir les nouveautés par e-mail", with the same words in each language.
 */
export const ANNOUNCEMENT_EMAIL_TEXTS: Record<
  Locale,
  {
    when: string;
    where: string;
    link: string;
    eventLink: string;
    reason: string;
    unsubscribe: string;
    unsubscribeText: string;
    fallback: string;
  }
> = {
  fr: {
    when: "Quand :",
    where: "Où :",
    link: "En savoir plus",
    eventLink: "Voir l'événement",
    reason: "Tu reçois cet e-mail parce que tu as activé « Recevoir les nouveautés par e-mail » dans ton profil SahaFit.",
    unsubscribe: "Se désabonner en un clic",
    unsubscribeText: "Pour ne plus recevoir ces e-mails, ouvre ce lien :",
    fallback: "Si le bouton ne fonctionne pas, copie ce lien dans ton navigateur :",
  },
  en: {
    when: "When:",
    where: "Where:",
    link: "Learn more",
    eventLink: "See the event",
    reason: "You get this e-mail because you turned on “Get news by e-mail” in your SahaFit profile.",
    unsubscribe: "Unsubscribe in one click",
    unsubscribeText: "To stop these e-mails, open this link:",
    fallback: "If the button does not work, copy this link into your browser:",
  },
  es: {
    when: "Cuándo:",
    where: "Dónde:",
    link: "Más información",
    eventLink: "Ver el evento",
    reason: "Recibes este correo porque activaste «Recibir las novedades por e-mail» en tu perfil de SahaFit.",
    unsubscribe: "Darte de baja con un clic",
    unsubscribeText: "Para dejar de recibir estos correos, abre este enlace:",
    fallback: "Si el botón no funciona, copia este enlace en tu navegador:",
  },
  pt: {
    when: "Quando:",
    where: "Onde:",
    link: "Saber mais",
    eventLink: "Ver o evento",
    reason: "Recebe este e-mail porque ativou «Receber as novidades por e-mail» no seu perfil SahaFit.",
    unsubscribe: "Cancelar a subscrição com um clique",
    unsubscribeText: "Para deixar de receber estes e-mails, abra este link:",
    fallback: "Se o botão não funcionar, copie este link para o seu navegador:",
  },
  ru: {
    when: "Когда:",
    where: "Где:",
    link: "Подробнее",
    eventLink: "Открыть событие",
    reason: "Вы получаете это письмо, потому что в вашем профиле SahaFit включена опция «Получать новости по e-mail».",
    unsubscribe: "Отписаться в один клик",
    unsubscribeText: "Чтобы больше не получать эти письма, откройте эту ссылку:",
    fallback: "Если кнопка не работает, скопируйте эту ссылку в браузер:",
  },
  "zh-CN": {
    when: "时间：",
    where: "地点：",
    link: "了解更多",
    eventLink: "查看活动",
    reason: "你收到这封邮件，是因为你在 SahaFit 个人资料中开启了“通过邮件接收新闻”。",
    unsubscribe: "一键退订",
    unsubscribeText: "如不想再收到这些邮件，请打开此链接：",
    fallback: "如果按钮无法使用，请将此链接复制到浏览器中：",
  },
  ar: {
    when: "متى:",
    where: "أين:",
    link: "اعرف المزيد",
    eventLink: "عرض الفعالية",
    reason: "تصلك هذه الرسالة لأنك فعّلت «تلقي الأخبار عبر البريد الإلكتروني» في ملفك الشخصي على SahaFit.",
    unsubscribe: "إلغاء الاشتراك بنقرة واحدة",
    unsubscribeText: "لإيقاف هذه الرسائل، افتح هذا الرابط:",
    fallback: "إذا لم يعمل الزر، انسخ هذا الرابط في متصفحك:",
  },
};

export function announcementEmailTexts(locale: string | null | undefined) {
  return ANNOUNCEMENT_EMAIL_TEXTS[preferredLocale(locale)];
}

/** "Nouveauté : <title>" (French puts a space before the colon, Chinese a full-width colon, Arabic its own order). */
export function announcementEmailSubject(locale: string | null | undefined, kind: AnnouncementKind, title: string): string {
  const lang = preferredLocale(locale);
  const label = announcementKindLabel(lang, kind);
  return lang === "zh-CN" ? `${label}${colon(lang)}${title}` : `${label}${colon(lang)} ${title}`;
}

/**
 * The date and time of an event for the e-mail, in the member's language, at Paris time with the zone named (the admin
 * enters it in French time; the bell shows it in the reader's own time zone instead).
 */
export function formatEventDate(locale: string | null | undefined, date: Date): string {
  const lang = preferredLocale(locale);
  const when = new Intl.DateTimeFormat(lang, { dateStyle: "full", timeStyle: "short", timeZone: "Europe/Paris" }).format(date);
  // dateStyle cannot be combined with timeZoneName: the zone ("UTC+2") is read on its own
  const zone = new Intl.DateTimeFormat(lang, { timeZone: "Europe/Paris", timeZoneName: "short" })
    .formatToParts(date)
    .find((part) => part.type === "timeZoneName")?.value;
  return zone ? `${when} (${zone})` : when;
}

/**
 * A link of the announcement as an e-mail needs it: a page of the site becomes a full address in the member's language
 * ("/pilates" -> https://<site>/en/pilates; "/fr/pilates" keeps its language). Opened from a mail app the site has no
 * cookie to go by, and would show French.
 */
export function absoluteAnnouncementLink(link: string | null, base: string, locale: string | null | undefined): string | null {
  if (!link) return null;
  return link.startsWith("/") ? `${base.replace(/\/$/, "")}${localizedPath(preferredLocale(locale), link)}` : link;
}

/** The text part of the e-mail (mailboxes without HTML, and the spam filters that compare both parts). */
export function announcementEmailPlainText({
  locale,
  title,
  body,
  kind,
  eventAt,
  eventPlace,
  linkUrl,
  unsubscribeUrl,
}: {
  locale: string | null;
  title: string;
  body: string;
  kind: AnnouncementKind;
  eventAt: Date | null;
  eventPlace: string | null;
  linkUrl: string | null;
  unsubscribeUrl: string;
}): string {
  const texts = announcementEmailTexts(locale);
  const event: string[] = [];
  if (kind === "event" && eventAt) event.push(`${texts.when} ${formatEventDate(locale, eventAt)}`);
  if (kind === "event" && eventPlace) event.push(`${texts.where} ${eventPlace}`);
  return [
    title,
    "",
    body,
    ...(event.length > 0 ? ["", ...event] : []),
    ...(linkUrl ? ["", `${kind === "event" ? texts.eventLink : texts.link}${colon(locale)} ${linkUrl}`] : []),
    "",
    "--",
    texts.reason,
    `${texts.unsubscribeText} ${unsubscribeUrl}`,
  ].join("\n");
}

/** French puts a space before the colon, Chinese uses the full-width one */
function colon(locale: string | null): string {
  const lang = preferredLocale(locale);
  return lang === "fr" ? " :" : lang === "zh-CN" ? "：" : ":";
}
