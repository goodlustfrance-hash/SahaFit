import { ADMIN_NOTIFICATION_KINDS, isNotificationKind, notificationHref, parseNotificationData } from "../model/notification-kinds";
import { BELL_ANNOUNCEMENTS_LIMIT, BELL_NOTIFICATIONS_LIMIT, isAnnouncementRead, mergeReadIds } from "../model/bell";
import { markNotificationsRead } from "./notify.server";

import type { NotificationKind, Prisma } from "@prisma/client";
import type { BellAnnouncement, BellFeed, BellNotification, MarkReadRequest } from "../model/bell";

import { prisma } from "@/shared/lib/prisma";
import { notBannedOwnerWhere } from "@/features/programs/lib/banned-owner";
import { localizeAnnouncement, parseAnnouncementContent, safeImageUrl, safeLinkUrl } from "@/features/announcements/model/announcement";

/** The kinds a coach sends a member about one of their programs */
const COACH_PROGRAM_KINDS = ["program_invited", "program_added"] as const satisfies readonly NotificationKind[];

/**
 * The bell's own part, the same for every account: the latest notifications of the account and the latest published
 * announcements in the reader's language, with what is still unread.
 */
export async function bellFeed(userId: string, locale: string | null | undefined, now = new Date()): Promise<BellFeed> {
  const visible: Prisma.NotificationWhereInput = {
    userId,
    AND: [
      // The reports and blocks (members' names, their reasons) only while the account is an admin: one no longer admin
      // keeps none of them, nor their unread count
      { OR: [{ kind: { notIn: [...ADMIN_NOTIFICATION_KINDS] } }, { user: { role: "admin" } }] },
      // A banned coach's invitations and new programs leave the members' bells, list and count, with the programs
      // themselves (App Store rule 1.2), and come back with them when the ban ends; they always name their program
      // (notifyProgramSent). A positive condition: negated, the owner join would also drop the bans without an end date
      { OR: [{ kind: { notIn: [...COACH_PROGRAM_KINDS] } }, { program: { is: notBannedOwnerWhere(now) } }] },
    ],
  };
  const [rows, unreadNotifications, announcementRows, account] = await Promise.all([
    prisma.notification.findMany({
      where: visible,
      orderBy: { createdAt: "desc" },
      take: BELL_NOTIFICATIONS_LIMIT,
      select: { id: true, kind: true, data: true, readAt: true, createdAt: true },
    }),
    prisma.notification.count({ where: { ...visible, readAt: null } }),
    prisma.announcement.findMany({
      where: { status: "published", publishedAt: { lte: now } },
      orderBy: { publishedAt: "desc" },
      take: BELL_ANNOUNCEMENTS_LIMIT,
      select: { id: true, kind: true, content: true, linkUrl: true, imageUrl: true, eventAt: true, eventPlace: true, publishedAt: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { createdAt: true, announcementReadState: { select: { readAt: true, readIds: true } } },
    }),
  ]);

  const notifications = rows.flatMap((row): BellNotification[] => {
    if (!isNotificationKind(row.kind)) return [];
    const data = parseNotificationData(row.kind, row.data);
    if (!data) return [];
    return [
      {
        id: row.id,
        kind: row.kind,
        data,
        href: notificationHref(row.kind, data),
        read: row.readAt !== null,
        createdAt: row.createdAt.toISOString(),
      } as BellNotification,
    ];
  });

  const marks = account?.announcementReadState ?? null;
  const createdAt = account?.createdAt ?? now;
  const announcements = announcementRows.flatMap((row): BellAnnouncement[] => {
    if (!row.publishedAt) return [];
    const content = parseAnnouncementContent(row.content);
    if (!content.fr.title) return [];
    const text = localizeAnnouncement(content, locale);
    return [
      {
        id: row.id,
        kind: row.kind,
        title: text.title,
        body: text.body,
        lang: text.lang,
        linkUrl: safeLinkUrl(row.linkUrl),
        imageUrl: safeImageUrl(row.imageUrl),
        eventAt: row.kind === "event" ? (row.eventAt?.toISOString() ?? null) : null,
        eventPlace: row.kind === "event" ? row.eventPlace : null,
        publishedAt: row.publishedAt.toISOString(),
        read: isAnnouncementRead({ id: row.id, publishedAt: row.publishedAt }, marks, createdAt),
      },
    ];
  });

  return { notifications, announcements, unread: unreadNotifications + announcements.filter((item) => !item.read).length };
}

/**
 * Announcements read: "all" when the bell is opened (everything published up to now), or the ones opened one by one.
 * Only published announcements are recorded.
 */
export async function markAnnouncementsRead(userId: string, ids: readonly string[] | "all", now = new Date()): Promise<void> {
  if (ids === "all") {
    await prisma.announcementReadState.upsert({
      where: { userId },
      create: { userId, readAt: now, readIds: [] },
      update: { readAt: now, readIds: [] },
    });
    return;
  }
  if (ids.length === 0) return;
  const [published, state] = await Promise.all([
    prisma.announcement.findMany({ where: { id: { in: [...ids] }, status: "published" }, select: { id: true } }),
    prisma.announcementReadState.findUnique({ where: { userId }, select: { readIds: true } }),
  ]);
  if (published.length === 0) return;
  const readIds = mergeReadIds(
    state?.readIds ?? [],
    published.map((row) => row.id),
  );
  await prisma.announcementReadState.upsert({ where: { userId }, create: { userId, readIds }, update: { readIds } });
}

/** POST /api/notifications/read */
export async function markBellRead(userId: string, request: MarkReadRequest, now = new Date()): Promise<void> {
  if (request.all) {
    await Promise.all([markNotificationsRead(userId, "all", now), markAnnouncementsRead(userId, "all", now)]);
    return;
  }
  await Promise.all([
    request.notificationIds?.length ? markNotificationsRead(userId, request.notificationIds, now) : Promise.resolve(0),
    request.announcementIds?.length ? markAnnouncementsRead(userId, request.announcementIds, now) : Promise.resolve(),
  ]);
}
