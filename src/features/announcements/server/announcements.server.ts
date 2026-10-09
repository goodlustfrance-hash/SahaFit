import { parseAnnouncementContent, publishProblems } from "../model/announcement";

import type { AnnouncementKind, AnnouncementStatus, Prisma } from "@prisma/client";
import type { AnnouncementContent, ParsedAnnouncementInput } from "../model/announcement";

import { prisma } from "@/shared/lib/prisma";

/**
 * Admin → Annonces: the announcements as stored, their drafts, publication and removal. The callers (the admin actions)
 * check the admin role; nothing here does.
 */

/** A refusal for the admin, in French like the rest of the admin */
export class AnnouncementError extends Error {}

const adminSelect = {
  id: true,
  kind: true,
  status: true,
  content: true,
  linkUrl: true,
  imageUrl: true,
  eventAt: true,
  eventPlace: true,
  publishedAt: true,
  pushRequestedAt: true,
  pushSentCount: true,
  pushSentAt: true,
  emailRequestedAt: true,
  emailSentCount: true,
  emailFailedCount: true,
  emailSentAt: true,
  createdAt: true,
  updatedAt: true,
  author: { select: { firstName: true, lastName: true, name: true, email: true } },
} as const satisfies Prisma.AnnouncementSelect;

type AdminRow = Prisma.AnnouncementGetPayload<{ select: typeof adminSelect }>;

/** One announcement for the admin page (dates as ISO strings, ready for a client component) */
export interface AdminAnnouncement {
  id: string;
  kind: AnnouncementKind;
  status: AnnouncementStatus;
  content: AnnouncementContent;
  linkUrl: string | null;
  imageUrl: string | null;
  eventAt: string | null;
  eventPlace: string | null;
  publishedAt: string | null;
  author: string | null;
  createdAt: string;
  updatedAt: string;
  /** Sending progress: requested at publication, how many reached, finished when sentAt is set */
  push: { requestedAt: string | null; sent: number; sentAt: string | null };
  email: { requestedAt: string | null; sent: number; failed: number; sentAt: string | null };
}

const iso = (date: Date | null) => date?.toISOString() ?? null;

function toAdmin(row: AdminRow): AdminAnnouncement {
  const author = row.author ? `${row.author.firstName} ${row.author.lastName}`.trim() || row.author.name || row.author.email : null;
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    content: parseAnnouncementContent(row.content),
    linkUrl: row.linkUrl,
    imageUrl: row.imageUrl,
    eventAt: iso(row.eventAt),
    eventPlace: row.eventPlace,
    publishedAt: iso(row.publishedAt),
    author,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    push: { requestedAt: iso(row.pushRequestedAt), sent: row.pushSentCount, sentAt: iso(row.pushSentAt) },
    email: { requestedAt: iso(row.emailRequestedAt), sent: row.emailSentCount, failed: row.emailFailedCount, sentAt: iso(row.emailSentAt) },
  };
}

/** Every announcement, the latest first (drafts with the others: the admin page sorts them by status). */
export async function listAnnouncementsForAdmin(take = 100): Promise<AdminAnnouncement[]> {
  const rows = await prisma.announcement.findMany({ orderBy: { createdAt: "desc" }, take, select: adminSelect });
  return rows.map(toAdmin);
}

export async function getAnnouncementForAdmin(id: string): Promise<AdminAnnouncement | null> {
  const row = await prisma.announcement.findUnique({ where: { id }, select: adminSelect });
  return row ? toAdmin(row) : null;
}

/**
 * Creates a draft (no id) or saves the changes of an announcement. A published one may be corrected: the bell shows the
 * new text at once; what was already sent by push or e-mail is not sent again.
 */
export async function saveAnnouncement(authorId: string, input: ParsedAnnouncementInput): Promise<AdminAnnouncement> {
  const data = {
    kind: input.kind,
    content: input.content as unknown as Prisma.InputJsonValue,
    linkUrl: input.linkUrl,
    imageUrl: input.imageUrl,
    // Only an event has a date and a place: switching the kind drops them
    eventAt: input.kind === "event" ? input.eventAt : null,
    eventPlace: input.kind === "event" ? input.eventPlace : null,
  };
  if (!input.id) {
    return toAdmin(await prisma.announcement.create({ data: { ...data, authorId }, select: adminSelect }));
  }
  const exists = await prisma.announcement.count({ where: { id: input.id } });
  if (!exists) throw new AnnouncementError("Annonce introuvable.");
  return toAdmin(await prisma.announcement.update({ where: { id: input.id }, data, select: adminSelect }));
}

/**
 * Publishes it (members see it in the bell at once) and records which sendings the admin asked for. A sending asked
 * once stays asked: publishing again after unpublishing never sends it a second time, and asking for it later (e-mail
 * after a first publication with push only) sends only that one. The sending itself is deliverAnnouncement's.
 */
export async function publishAnnouncement(
  id: string,
  send: { push: boolean; email: boolean },
  now = new Date(),
): Promise<AdminAnnouncement> {
  const row = await prisma.announcement.findUnique({
    where: { id },
    select: {
      kind: true,
      content: true,
      eventAt: true,
      eventPlace: true,
      linkUrl: true,
      publishedAt: true,
      pushRequestedAt: true,
      emailRequestedAt: true,
    },
  });
  if (!row) throw new AnnouncementError("Annonce introuvable.");
  const problems = publishProblems({ ...row, content: parseAnnouncementContent(row.content) });
  if (problems.length > 0) throw new AnnouncementError(problems.join(" "));
  const updated = await prisma.announcement.update({
    where: { id },
    data: {
      status: "published",
      publishedAt: row.publishedAt ?? now,
      pushRequestedAt: row.pushRequestedAt ?? (send.push ? now : null),
      emailRequestedAt: row.emailRequestedAt ?? (send.email ? now : null),
    },
    select: adminSelect,
  });
  return toAdmin(updated);
}

/** Out of the bell (a sending in progress stops after its current batch, and goes on if it is published again). */
export async function unpublishAnnouncement(id: string): Promise<AdminAnnouncement> {
  const { count } = await prisma.announcement.updateMany({ where: { id, status: "published" }, data: { status: "unpublished" } });
  const row = await prisma.announcement.findUnique({ where: { id }, select: adminSelect });
  if (!row) throw new AnnouncementError("Annonce introuvable.");
  if (count === 0 && row.status !== "unpublished") throw new AnnouncementError("Cette annonce n'est pas publiée.");
  return toAdmin(row);
}

/** Gone for good (the read marks that name it are harmless and drop out by themselves). */
export async function deleteAnnouncement(id: string): Promise<void> {
  const { count } = await prisma.announcement.deleteMany({ where: { id } });
  if (count === 0) throw new AnnouncementError("Annonce introuvable.");
}
