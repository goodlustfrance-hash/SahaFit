import { z } from "zod";

import type { Locale } from "locales/types";
import type { AiSignalKind, AiSignalSeverity, AiSignalStatus, AnnouncementKind, NotificationKind } from "@prisma/client";
import type { NotificationData } from "./notification-kinds";

/**
 * What GET /api/notifications answers every signed-in account, for the header bell: the account's notifications and
 * the team's announcements in the reader's language with their read marks (BellFeed), plus, for coaches and admins,
 * the AI alerts about their students exactly as before (BellAlerts).
 */

/** Latest notifications and announcements in the panel */
export const BELL_NOTIFICATIONS_LIMIT = 20;
export const BELL_ANNOUNCEMENTS_LIMIT = 10;
/** A member who never opened the bell: the announcements of the month before their sign-up still count as new */
export const NEW_MEMBER_UNREAD_DAYS = 30;
/** Announcements opened one by one since the bell was last opened, kept per member (the oldest go first) */
export const READ_IDS_MAX = 50;

export type BellRole = "member" | "coach" | "admin";

/** One notification, its sentence to write from `kind` and `data` in the reader's language. href: a path without locale. */
export type BellNotification = {
  [K in NotificationKind]: { id: string; kind: K; data: NotificationData<K>; href: string; read: boolean; createdAt: string };
}[NotificationKind];

export interface BellAnnouncement {
  id: string;
  kind: AnnouncementKind;
  title: string;
  /** Plain text with line breaks */
  body: string;
  /** The language of title and body: the reader's, or French when it is not translated (for dir="rtl" on Arabic) */
  lang: Locale;
  /** A page of the site ("/fr/pilates") or an https address */
  linkUrl: string | null;
  imageUrl: string | null;
  /** ISO date of an event, shown in the reader's time zone */
  eventAt: string | null;
  eventPlace: string | null;
  publishedAt: string;
  read: boolean;
}

export interface BellFeed {
  notifications: BellNotification[];
  announcements: BellAnnouncement[];
  /** Unread notifications (all of them) + unread announcements among those listed; the AI alerts count apart (`open`) */
  unread: number;
}

export const EMPTY_BELL_FEED: BellFeed = { notifications: [], announcements: [], unread: 0 };

/** A student alert of the AI coach, as the bell has always listed them */
export interface BellAlertItem {
  id: string;
  kind: AiSignalKind;
  severity: AiSignalSeverity;
  status: AiSignalStatus;
  summary: string;
  updatedAt: string;
  member: string;
}

export type BellAlerts =
  | { role: "admin" | "coach"; locked?: undefined; open: number; href: string; items: BellAlertItem[] }
  /** A coach without a coach plan in force: no student alerts, the coach plans instead */
  | { role: "coach"; locked: true; open: 0; href: string; items: [] }
  | { role: "member"; open: 0; items: [] };

export type NotificationsResponse = BellAlerts & BellFeed;

/** What a member read of the announcements (AnnouncementReadState), null before they ever opened the bell */
export interface AnnouncementReadMarks {
  readAt: Date | null;
  readIds: string[];
}

/**
 * An announcement is read when it was published before the bell was last opened, or opened on its own since. Before
 * the first opening, what was published more than NEW_MEMBER_UNREAD_DAYS before the account was made counts as read:
 * a new member is not greeted by a year of news marked new.
 */
export function isAnnouncementRead(
  announcement: { id: string; publishedAt: Date },
  marks: AnnouncementReadMarks | null,
  accountCreatedAt: Date,
): boolean {
  const since = marks?.readAt ?? new Date(accountCreatedAt.getTime() - NEW_MEMBER_UNREAD_DAYS * 24 * 60 * 60 * 1000);
  return announcement.publishedAt.getTime() <= since.getTime() || (marks?.readIds.includes(announcement.id) ?? false);
}

/** The ids opened one by one, with the new ones, without repeats, the latest READ_IDS_MAX. */
export function mergeReadIds(current: readonly string[], added: readonly string[]): string[] {
  const merged = [...current.filter((id) => !added.includes(id)), ...added];
  return [...new Set(merged)].slice(-READ_IDS_MAX);
}

const ids = z.array(z.string().min(1).max(64)).max(100);

/**
 * POST /api/notifications/read: `all` marks every notification and every announcement read (the bell was opened);
 * the ids mark those only (one item opened).
 */
export const markReadSchema = z
  .object({ all: z.boolean().optional(), notificationIds: ids.optional(), announcementIds: ids.optional() })
  .refine((body) => body.all === true || Boolean(body.notificationIds?.length) || Boolean(body.announcementIds?.length), {
    message: "Nothing to mark",
  });

export type MarkReadRequest = z.infer<typeof markReadSchema>;
