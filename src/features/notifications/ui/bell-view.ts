
import type { NotificationKind } from "@prisma/client";
import type { BellFeed, BellNotification, NotificationsResponse } from "../model/bell";

import { BELL_OPEN_PARAM, safeLinkUrl } from "@/features/announcements/model/announcement";

/**
 * What the header bell shows of GET /api/notifications, without React: the red count, the read marks the bell keeps
 * on this device until the server has them (offline, request in flight), the words of each notification and where the
 * links lead.
 */

/** The red count: unread notifications and announcements, plus the AI alerts still to handle (coaches and admins). */
export function bellBadgeCount(response: Pick<NotificationsResponse, "open" | "unread"> | null): number {
  if (!response) return 0;
  return Math.max(0, response.unread) + Math.max(0, response.open);
}

export const badgeText = (count: number) => (count > 9 ? "9+" : String(count));

/** The most ids POST /api/notifications/read takes per list (markReadSchema) */
export const READ_IDS_LIMIT = 100;

/**
 * Items read on this device that the server may not know yet. `all`: the bell sent "everything read" when it was
 * opened, so the unread notifications beyond the listed ones (the server counts them all, lists the latest 20) count
 * as read too until the next answer of the server.
 */
export interface LocalReadMarks {
  notificationIds: readonly string[];
  announcementIds: readonly string[];
  all: boolean;
}

export const NO_LOCAL_READS: LocalReadMarks = { notificationIds: [], announcementIds: [], all: false };

export interface FeedIds {
  notificationIds: string[];
  announcementIds: string[];
}

/** The listed notifications and announcements still unread */
export function unreadFeedIds(feed: BellFeed): FeedIds {
  return {
    notificationIds: feed.notifications.filter((item) => !item.read).map((item) => item.id),
    announcementIds: feed.announcements.filter((item) => !item.read).map((item) => item.id),
  };
}

type ReadonlyFeedIds = { readonly [K in keyof FeedIds]: readonly string[] };

export const hasIds = (ids: ReadonlyFeedIds) => ids.notificationIds.length > 0 || ids.announcementIds.length > 0;

/** Both lists without repeats, the latest READ_IDS_LIMIT of each (what one request can carry). */
export function mergeFeedIds(current: ReadonlyFeedIds, added: ReadonlyFeedIds): FeedIds {
  const merge = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])].slice(-READ_IDS_LIMIT);
  return {
    notificationIds: merge(current.notificationIds, added.notificationIds),
    announcementIds: merge(current.announcementIds, added.announcementIds),
  };
}

/** The feed as this device knows it: the items read here count as read, and the unread count follows. */
export function withLocalReads<T extends BellFeed>(feed: T, marks: LocalReadMarks): T {
  if (!marks.all && marks.notificationIds.length === 0 && marks.announcementIds.length === 0) return feed;
  const notificationIds = new Set(marks.notificationIds);
  const announcementIds = new Set(marks.announcementIds);
  const listedUnread = feed.notifications.filter((item) => !item.read).length + feed.announcements.filter((item) => !item.read).length;
  // Unread notifications older than the listed ones: only an "all read" covers them
  const hiddenUnread = marks.all ? 0 : Math.max(0, feed.unread - listedUnread);
  const notifications = feed.notifications.map((item) => (!item.read && notificationIds.has(item.id) ? { ...item, read: true } : item));
  const announcements = feed.announcements.map((item) => (!item.read && announcementIds.has(item.id) ? { ...item, read: true } : item));
  const unread = notifications.filter((item) => !item.read).length + announcements.filter((item) => !item.read).length + hiddenUnread;
  return { ...feed, notifications, announcements, unread };
}

/**
 * The words of each notification kind (`notifications.kind_<kind>`) and the names they hold, as placeholders. The
 * sentence is written in the reader's language from the snapshot of the moment (names, program title).
 */
export const NOTIFICATION_TEXT_PLACEHOLDERS = {
  program_invited: ["coach", "program"],
  program_added: ["coach", "program"],
  program_accepted: ["member", "program"],
  program_declined: ["member", "program"],
  program_reported: ["coach", "member", "program"],
  coach_blocked: ["coach", "member"],
} as const satisfies Record<NotificationKind, readonly string[]>;

type Placeholder<K extends NotificationKind> = (typeof NOTIFICATION_TEXT_PLACEHOLDERS)[K][number];

/** The names to put in the sentence of a notification, by placeholder. */
export function notificationTextParams<N extends BellNotification>(notification: N): Record<Placeholder<N["kind"]>, string>;
export function notificationTextParams(notification: BellNotification): Record<string, string> {
  switch (notification.kind) {
    case "program_invited":
    case "program_added":
      return { coach: notification.data.coachName, program: notification.data.programTitle };
    case "program_accepted":
    case "program_declined":
      return { member: notification.data.memberName, program: notification.data.programTitle };
    case "program_reported":
      return { member: notification.data.memberName, program: notification.data.programTitle, coach: notification.data.coachName };
    case "coach_blocked":
      return { member: notification.data.memberName, coach: notification.data.coachName };
    default:
      return {};
  }
}

/** The member's own words of a report, shown under the sentence (admins only), else null. */
export function notificationDetail(notification: BellNotification): string | null {
  return notification.kind === "program_reported" ? (notification.data.reason ?? null) : null;
}

/** The link of an announcement, checked again on this side: a page of the site, or an https address opened apart. */
export function announcementLink(url: string | null | undefined): { href: string; external: boolean } | null {
  const safe = safeLinkUrl(url);
  return safe ? { href: safe, external: !safe.startsWith("/") } : null;
}

/**
 * The date and time of an event in the reader's language and time zone: the weekday helps more than the year, which
 * is only written when it is not the current one. The zone is named ("UTC+1"): the e-mail gives the time in Paris, and
 * a reader elsewhere sees why the two differ.
 */
export function formatEventDate(iso: string, locale: string, now = new Date(), timeZone?: string): string {
  const date = new Date(iso);
  const year = (value: Date) => new Intl.DateTimeFormat("en", { year: "numeric", timeZone }).format(value);
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(year(date) === year(now) ? {} : { year: "numeric" as const }),
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
    timeZone,
  }).format(date);
}

/** A text long enough to be folded in the panel (a "see more" opens it). */
export function isLongAnnouncementBody(body: string): boolean {
  return body.length > 220 || body.split("\n").length > 4;
}

/** The address of a push notification about an announcement asks the bell to open itself (?bell=open). */
export function wantsBellOpen(search: string): boolean {
  return new URLSearchParams(search).get(BELL_OPEN_PARAM) === "open";
}

/** The same address without ?bell=open, so a reload or a shared link does not open the bell again. */
export function withoutBellParam(pathname: string, search: string, hash = ""): string {
  const params = new URLSearchParams(search);
  params.delete(BELL_OPEN_PARAM);
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ""}${hash}`;
}
