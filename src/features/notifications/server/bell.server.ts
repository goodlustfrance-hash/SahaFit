import { ADMIN_NOTIFICATION_KINDS, isNotificationKind, notificationHref, parseNotificationData } from "../model/notification-kinds";
import { BELL_ANNOUNCEMENTS_LIMIT, BELL_NOTIFICATIONS_LIMIT, isAnnouncementRead, mergeReadIds } from "../model/bell";
import { markNotificationsRead } from "./notify.server";

import type { Prisma } from "@prisma/client";
import type { NotificationData } from "../model/notification-kinds";
import type { BellAnnouncement, BellFeed, BellNotification, MarkReadRequest } from "../model/bell";

import { prisma } from "@/shared/lib/prisma";
import { notBannedOwnerWhere } from "@/features/programs/lib/banned-owner";
import { localizeAnnouncement, parseAnnouncementContent, safeImageUrl, safeLinkUrl } from "@/features/announcements/model/announcement";

/**
 * The bell's own part, the same for every account: the latest notifications of the account and the latest published
 * announcements in the reader's language, with what is still unread.
 */
export async function bellFeed(userId: string, locale: string | null | undefined, now = new Date()): Promise<BellFeed> {
  // The reports and blocks (members' names, their reasons) only while the account is an admin: one no longer admin
  // keeps none of them, nor their unread count
  const visible: Prisma.NotificationWhereInput = {
    userId,
    OR: [{ kind: { notIn: [...ADMIN_NOTIFICATION_KINDS] } }, { user: { role: "admin" } }],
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

  // A banned coach's invitations and new programs leave the members' bells with the programs themselves (App Store rule
  // 1.2), and come back with them when the ban ends
  const coachProgramSlugs = rows.flatMap((row) => {
    if (row.kind !== "program_invited" && row.kind !== "program_added") return [];
    const data = parseNotificationData(row.kind, row.data);
    return data ? [data.programSlug] : [];
  });
  const bannedSlugs = new Set(
    coachProgramSlugs.length === 0
      ? []
      : (
          await prisma.program.findMany({
            where: { slug: { in: coachProgramSlugs }, NOT: notBannedOwnerWhere(now) },
            select: { slug: true },
          })
        ).map((program) => program.slug),
  );
  let hiddenUnread = 0;

  const notifications = rows.flatMap((row): BellNotification[] => {
    if (!isNotificationKind(row.kind)) return [];
    const data = parseNotificationData(row.kind, row.data);
    if (!data) return [];
    const fromCoach = row.kind === "program_invited" || row.kind === "program_added";
    if (fromCoach && bannedSlugs.has((data as NotificationData<"program_invited">).programSlug)) {
      if (row.readAt === null) hiddenUnread += 1;
      return [];
    }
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

  const unread = Math.max(0, unreadNotifications - hiddenUnread) + announcements.filter((item) => !item.read).length;
  return { notifications, announcements, unread };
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
