import { announcementInputSchema, ANNOUNCEMENT_LOCALES, missingTranslations, publishProblems, TRANSLATED_LOCALES } from "../model/announcement";

import type { AnnouncementKind } from "@prisma/client";
import type { AdminAnnouncement } from "../server/announcements.server";
import type { AnnouncementContent, AnnouncementInput, AnnouncementText, TranslatedLocale } from "../model/announcement";

/**
 * The form of Admin → Annonces as the admin types it, and its way to the server action: every language is there (empty
 * strings until filled), and the event date is the Paris wall time an <input type="datetime-local"> holds. The checks
 * are the foundation's own schema (announcementInputSchema), so the form refuses exactly what the server refuses.
 */

export type AnnouncementLocale = (typeof ANNOUNCEMENT_LOCALES)[number];

export interface AnnouncementDraft {
  /** null until the first save creates it */
  id: string | null;
  kind: AnnouncementKind;
  texts: Record<AnnouncementLocale, AnnouncementText>;
  linkUrl: string;
  imageUrl: string;
  /** "YYYY-MM-DDTHH:mm" at Paris time, or "" (events only) */
  eventAt: string;
  eventPlace: string;
}

const emptyTexts = (): Record<AnnouncementLocale, AnnouncementText> =>
  Object.fromEntries(ANNOUNCEMENT_LOCALES.map((locale) => [locale, { title: "", body: "" }])) as Record<AnnouncementLocale, AnnouncementText>;

export function emptyDraft(kind: AnnouncementKind = "feature"): AnnouncementDraft {
  return { id: null, kind, texts: emptyTexts(), linkUrl: "", imageUrl: "", eventAt: "", eventPlace: "" };
}

export function draftFromAnnouncement(announcement: AdminAnnouncement): AnnouncementDraft {
  const texts = emptyTexts();
  for (const locale of ANNOUNCEMENT_LOCALES) {
    const text = announcement.content[locale];
    if (text) texts[locale] = { title: text.title, body: text.body };
  }
  return {
    id: announcement.id,
    kind: announcement.kind,
    texts,
    linkUrl: announcement.linkUrl ?? "",
    imageUrl: announcement.imageUrl ?? "",
    eventAt: isoToParisWallTime(announcement.eventAt),
    eventPlace: announcement.eventPlace ?? "",
  };
}

// --- Paris time -------------------------------------------------------------------------------------------------------
// The e-mail shows an event at Paris time (announcement-email-texts.ts): the admin types it at Paris time too, whatever
// the time zone of the computer or phone used.

const PARIS = "Europe/Paris";
const parisParts = new Intl.DateTimeFormat("en-US", {
  timeZone: PARIS,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function parisFields(date: Date) {
  const parts = Object.fromEntries(parisParts.formatToParts(date).map((part) => [part.type, part.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** How far Paris is ahead of UTC at that instant, in ms (1 h in winter, 2 h in summer) */
function parisOffset(utcMs: number): number {
  const wholeSecond = Math.floor(utcMs / 1000) * 1000;
  const fields = parisFields(new Date(wholeSecond));
  return Date.UTC(fields.year, fields.month - 1, fields.day, fields.hour, fields.minute, fields.second) - wholeSecond;
}

const WALL_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/** "2026-10-20T18:30" at Paris time → ISO instant, or null when it is not a real date. */
export function parisWallTimeToIso(value: string): string | null {
  const match = WALL_TIME.exec(value.trim());
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1, 6).map(Number);
  if (month < 1 || month > 12 || hour > 23 || minute > 59) return null;
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  // Date.UTC rolls 31 February over to March: refused rather than moved
  if (new Date(wall).getUTCDate() !== day) return null;
  // The offset of the wall time read as UTC is right except within hours of a clock change: checked once more there
  const first = wall - parisOffset(wall);
  const second = wall - parisOffset(first);
  return new Date(second).toISOString();
}

/** ISO instant → "YYYY-MM-DDTHH:mm" at Paris time, for the date field ("" without a date). */
export function isoToParisWallTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const fields = parisFields(date);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${fields.year}-${two(fields.month)}-${two(fields.day)}T${two(fields.hour)}:${two(fields.minute)}`;
}

// --- To the server ----------------------------------------------------------------------------------------------------

/** The input of saveAnnouncementAction. Empty languages and, outside events, the date and place are left out. */
export function draftToInput(draft: AnnouncementDraft): AnnouncementInput {
  const content: AnnouncementInput["content"] = { fr: draft.texts.fr };
  for (const locale of TRANSLATED_LOCALES) {
    const text = draft.texts[locale];
    if (text.title.trim() || text.body.trim()) content[locale] = text;
  }
  const event = draft.kind === "event";
  return {
    ...(draft.id ? { id: draft.id } : {}),
    kind: draft.kind,
    content,
    linkUrl: draft.linkUrl.trim() || null,
    imageUrl: draft.imageUrl.trim() || null,
    eventAt: event && draft.eventAt.trim() ? parisWallTimeToIso(draft.eventAt) : null,
    eventPlace: event ? draft.eventPlace.trim() || null : null,
  };
}

export type DraftField = "title" | "body" | "linkUrl" | "imageUrl" | "eventAt" | "eventPlace";

export interface DraftIssue {
  field: DraftField;
  /** For a title or a text: the language it is in */
  locale?: AnnouncementLocale;
  message: string;
}

const isLocale = (value: unknown): value is AnnouncementLocale => (ANNOUNCEMENT_LOCALES as readonly unknown[]).includes(value);
const TOP_FIELDS: readonly DraftField[] = ["linkUrl", "imageUrl", "eventAt", "eventPlace"];

/** What saving would refuse, field by field, with the server's own French messages. */
export function draftIssues(draft: AnnouncementDraft): DraftIssue[] {
  const issues: DraftIssue[] = [];
  // A date the field holds but that is not a real one would be dropped silently by draftToInput
  if (draft.kind === "event" && draft.eventAt.trim() && !parisWallTimeToIso(draft.eventAt)) {
    issues.push({ field: "eventAt", message: "Date de l'événement invalide." });
  }
  const parsed = announcementInputSchema.safeParse(draftToInput(draft));
  if (parsed.success) return issues;
  for (const issue of parsed.error.issues) {
    const [first, second, third] = issue.path;
    if (first === "content" && isLocale(second)) {
      issues.push({ field: third === "body" ? "body" : "title", locale: second, message: issue.message });
    } else if (TOP_FIELDS.includes(first as DraftField)) {
      issues.push({ field: first as DraftField, message: issue.message });
    } else {
      issues.push({ field: "title", locale: "fr", message: issue.message });
    }
  }
  return issues;
}

/** The French title is still empty: the one problem the form keeps quiet about until the admin tries to save */
export const isMissingFrenchTitle = (draft: AnnouncementDraft) => draft.texts.fr.title.trim() === "";

/** The content as the server keeps it (cleaned, empty languages dropped), or null while the form has errors */
function parsedDraft(draft: AnnouncementDraft) {
  const parsed = announcementInputSchema.safeParse(draftToInput(draft));
  return parsed.success ? parsed.data : null;
}

/**
 * Why it cannot be published yet (empty when it can), in French: the form's errors first, then the publication rules
 * of the foundation (French text, and for an event a date and a place or a link).
 */
export function publishBlockers(draft: AnnouncementDraft): string[] {
  const issues = draftIssues(draft);
  if (issues.length > 0) return [...new Set(issues.map((issue) => issue.message))];
  const parsed = parsedDraft(draft);
  if (!parsed) return ["Vérifie le formulaire."];
  return publishProblems(parsed);
}

/** The languages still without a title and a text (those members see the French one) */
export function draftMissingTranslations(draft: AnnouncementDraft): TranslatedLocale[] {
  const content: AnnouncementContent = { fr: draft.texts.fr };
  for (const locale of TRANSLATED_LOCALES) {
    const text = draft.texts[locale];
    content[locale] = { title: text.title.trim(), body: text.body.trim() };
  }
  return missingTranslations(content);
}

export const hasTranslatedText = (draft: AnnouncementDraft) =>
  TRANSLATED_LOCALES.some((locale) => draft.texts[locale].title.trim() || draft.texts[locale].body.trim());

/** Nothing typed yet (a new form that can be closed without asking) */
export const isBlankDraft = (draft: AnnouncementDraft) =>
  ANNOUNCEMENT_LOCALES.every((locale) => !draft.texts[locale].title.trim() && !draft.texts[locale].body.trim()) &&
  !draft.linkUrl.trim() &&
  !draft.imageUrl.trim() &&
  !draft.eventAt.trim() &&
  !draft.eventPlace.trim();

/** What the server would store, to compare two forms: spaces the server cleans away do not count as a change */
function fingerprint(draft: AnnouncementDraft): string {
  const { id: _id, ...rest } = draft;
  const parsed = parsedDraft({ ...draft, id: null });
  return parsed ? JSON.stringify(parsed) : `invalid:${JSON.stringify(rest)}`;
}

/** Changes not saved yet: against the saved version, or anything typed in a new form */
export function isDraftDirty(draft: AnnouncementDraft, saved: AnnouncementDraft | null): boolean {
  if (!saved) return !isBlankDraft(draft);
  return fingerprint(draft) !== fingerprint(saved);
}

/** The French text the translations were made from, to say when it changed since */
export const frenchSource = (draft: AnnouncementDraft) => `${draft.texts.fr.title.trim()}\n${draft.texts.fr.body.trim()}`;

/**
 * The result of "Traduire" put in the form: each language given replaces the one there; a language the AI left out
 * keeps what was there.
 */
export function applyTranslations(
  draft: AnnouncementDraft,
  translations: Partial<Record<TranslatedLocale, AnnouncementText>>,
): { draft: AnnouncementDraft; filled: TranslatedLocale[]; missing: TranslatedLocale[] } {
  const texts = { ...draft.texts };
  const filled: TranslatedLocale[] = [];
  const missing: TranslatedLocale[] = [];
  for (const locale of TRANSLATED_LOCALES) {
    const text = translations[locale];
    if (text && (text.title.trim() || text.body.trim())) {
      texts[locale] = { title: text.title, body: text.body };
      filled.push(locale);
    } else {
      missing.push(locale);
    }
  }
  return { draft: { ...draft, texts }, filled, missing };
}
