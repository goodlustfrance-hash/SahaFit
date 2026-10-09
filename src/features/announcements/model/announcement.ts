import { z } from "zod";

import type { Locale } from "locales/types";
import type { AnnouncementKind, AnnouncementStatus } from "@prisma/client";

import { preferredLocale } from "@/shared/constants/locale-preference";

/**
 * The SahaFit team's announcements to every member (Announcement in prisma/schema.prisma): written in French in
 * Admin → Annonces, translated into the other languages (by the AI, then checked by the admin), shown in the bell in
 * the member's language with French as the fallback, and sent once by push and/or e-mail when published.
 */

export const ANNOUNCEMENT_KINDS = ["feature", "news", "event"] as const satisfies readonly AnnouncementKind[];
export const ANNOUNCEMENT_STATUSES = ["draft", "published", "unpublished"] as const satisfies readonly AnnouncementStatus[];

/** French first: the language the admin writes in, and the fallback of every other */
export const ANNOUNCEMENT_LOCALES = ["fr", "en", "es", "pt", "ru", "zh-CN", "ar"] as const satisfies readonly Locale[];
/** The languages the "Traduire" button fills */
export const TRANSLATED_LOCALES = ["en", "es", "pt", "ru", "zh-CN", "ar"] as const satisfies readonly Locale[];
export type TranslatedLocale = (typeof TRANSLATED_LOCALES)[number];

export const ANNOUNCEMENT_TITLE_MAX = 120;
export const ANNOUNCEMENT_BODY_MAX = 2000;
export const ANNOUNCEMENT_PLACE_MAX = 200;
export const ANNOUNCEMENT_URL_MAX = 2000;

export interface AnnouncementText {
  title: string;
  body: string;
}

/** Per language; French is there once the announcement is saved, the others may be missing (French is shown then) */
export type AnnouncementContent = { fr: AnnouncementText } & Partial<Record<TranslatedLocale, AnnouncementText>>;

/** Plain text, line breaks kept (the bell and the e-mail show them as such; no HTML, no Markdown) */
const cleanBody = (value: string) =>
  value
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
const cleanTitle = (value: string) => value.replace(/\s+/g, " ").trim();

const textSchema = z.object({
  title: z
    .string()
    .transform(cleanTitle)
    .pipe(z.string().max(ANNOUNCEMENT_TITLE_MAX, `Titre trop long (${ANNOUNCEMENT_TITLE_MAX} caractères au plus).`)),
  body: z
    .string()
    .transform(cleanBody)
    .pipe(z.string().max(ANNOUNCEMENT_BODY_MAX, `Texte trop long (${ANNOUNCEMENT_BODY_MAX} caractères au plus).`)),
});

/** What the admin saves: the French title at least (a draft may have no text yet); an empty language is dropped. */
export const announcementContentSchema = z
  .object({
    fr: textSchema.refine((text) => text.title.length > 0, { message: "Le titre en français est obligatoire.", path: ["title"] }),
    en: textSchema.optional(),
    es: textSchema.optional(),
    pt: textSchema.optional(),
    ru: textSchema.optional(),
    "zh-CN": textSchema.optional(),
    ar: textSchema.optional(),
  })
  .transform((content): AnnouncementContent => {
    const result: AnnouncementContent = { fr: content.fr };
    for (const locale of TRANSLATED_LOCALES) {
      const text = content[locale];
      if (text && (text.title || text.body)) result[locale] = text;
    }
    return result;
  });

/** Browsers drop tabs and line breaks from an address: "/\t/host" would be read as "//host", another site */
const hasSpaceOrControl = (url: string) =>
  /\s/.test(url) || [...url].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f);

/**
 * A link of an announcement: a page of the site ("/pilates", opened in the reader's language, or "/fr/pilates") or an
 * https address. Anything else (javascript:, http:, a protocol-relative "//host", a path with a space or a control
 * character) is refused, since the bell and the e-mail make it a link.
 */
export function safeLinkUrl(value: string | null | undefined): string | null {
  const url = value?.trim();
  if (!url || url.length > ANNOUNCEMENT_URL_MAX) return null;
  if (url.startsWith("/")) return !url.startsWith("//") && !url.includes("\\") && !hasSpaceOrControl(url) ? url : null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/** An image of an announcement: an https address only (mailboxes and the store apps load nothing else). */
export function safeImageUrl(value: string | null | undefined): string | null {
  const url = value?.trim();
  if (!url || url.length > ANNOUNCEMENT_URL_MAX) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

const optionalUrl = (check: (value: string) => string | null, message: string) =>
  z
    .string()
    .nullish()
    .transform((value) => value?.trim() || null)
    .refine((value) => value === null || check(value) !== null, { message });

/** The form of Admin → Annonces (create when there is no id). eventAt is an ISO date (the admin's local time, converted by the page). */
export const announcementInputSchema = z.object({
  id: z.string().min(1).optional(),
  kind: z.enum(ANNOUNCEMENT_KINDS),
  content: announcementContentSchema,
  linkUrl: optionalUrl(safeLinkUrl, "Lien invalide : une page du site (ex. /pilates) ou une adresse https://."),
  imageUrl: optionalUrl(safeImageUrl, "Image invalide : une adresse https://."),
  eventAt: z
    .string()
    .nullish()
    .transform((value) => (value ? new Date(value) : null))
    .refine((value) => value === null || !Number.isNaN(value.getTime()), { message: "Date de l'événement invalide." }),
  eventPlace: z
    .string()
    .nullish()
    .transform((value) => value?.replace(/\s+/g, " ").trim() || null)
    .refine((value) => value === null || value.length <= ANNOUNCEMENT_PLACE_MAX, { message: "Lieu trop long." }),
});

export type AnnouncementInput = z.input<typeof announcementInputSchema>;
export type ParsedAnnouncementInput = z.output<typeof announcementInputSchema>;

/** The stored content (JSON column), each language checked on its own: a damaged language is dropped, not the rest. */
export function parseAnnouncementContent(raw: unknown): AnnouncementContent {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const read = (value: unknown): AnnouncementText | null => {
    const parsed = textSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
  };
  const content: AnnouncementContent = { fr: read(source.fr) ?? { title: "", body: "" } };
  for (const locale of TRANSLATED_LOCALES) {
    const text = read(source[locale]);
    if (text && (text.title || text.body)) content[locale] = text;
  }
  return content;
}

/** The text in the reader's language when it has a title and a text, else the French one; `lang` says which. */
export function localizeAnnouncement(content: AnnouncementContent, locale: string | null | undefined): AnnouncementText & { lang: Locale } {
  const wanted = preferredLocale(locale);
  const text = wanted === "fr" ? null : content[wanted as TranslatedLocale];
  if (text?.title && text.body) return { ...text, lang: wanted };
  return { ...content.fr, lang: "fr" };
}

/** The languages still to translate (or translated with an empty title or text): shown to the admin before publishing. */
export function missingTranslations(content: AnnouncementContent): TranslatedLocale[] {
  return TRANSLATED_LOCALES.filter((locale) => !content[locale]?.title || !content[locale]?.body);
}

/**
 * Why an announcement cannot be published yet, in French for the admin (empty when it can): the French title and
 * text, and for an event its date and a place or a link.
 */
export function publishProblems(announcement: {
  kind: AnnouncementKind;
  content: AnnouncementContent;
  eventAt: Date | null;
  eventPlace: string | null;
  linkUrl: string | null;
}): string[] {
  const problems: string[] = [];
  if (!announcement.content.fr.title) problems.push("Le titre en français est vide.");
  if (!announcement.content.fr.body) problems.push("Le texte en français est vide.");
  if (announcement.kind === "event") {
    if (!announcement.eventAt) problems.push("Un événement demande une date et une heure.");
    if (!announcement.eventPlace && !announcement.linkUrl) problems.push("Un événement demande un lieu ou un lien.");
  }
  return problems;
}

/**
 * Where a push notification of an announcement leads: the home page in the member's language, with the bell opened
 * (the header opens it when the address has ?bell=open).
 */
export const BELL_OPEN_PARAM = "bell";
export function announcementPushUrl(locale: string | null | undefined): string {
  return `/${preferredLocale(locale)}?${BELL_OPEN_PARAM}=open`;
}

/** The kind as the bell and the e-mail name it, per language ("Nouveauté", "News", "Événement" in French). */
export const ANNOUNCEMENT_KIND_LABELS: Record<Locale, Record<AnnouncementKind, string>> = {
  fr: { feature: "Nouveauté", news: "News", event: "Événement" },
  en: { feature: "New feature", news: "News", event: "Event" },
  es: { feature: "Novedad", news: "Noticias", event: "Evento" },
  pt: { feature: "Novidade", news: "Notícias", event: "Evento" },
  ru: { feature: "Новинка", news: "Новости", event: "Событие" },
  "zh-CN": { feature: "新功能", news: "资讯", event: "活动" },
  ar: { feature: "جديد", news: "أخبار", event: "فعالية" },
};

export function announcementKindLabel(locale: string | null | undefined, kind: AnnouncementKind): string {
  return ANNOUNCEMENT_KIND_LABELS[preferredLocale(locale)][kind];
}
