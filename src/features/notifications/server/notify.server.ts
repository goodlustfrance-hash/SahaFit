import { NOTIFICATION_DATA_SCHEMAS } from "../model/notification-kinds";

import type { NotificationKind, Prisma } from "@prisma/client";
import type { NotificationDataInput } from "../model/notification-kinds";

import { prisma } from "@/shared/lib/prisma";

/**
 * Writes the bell's notifications (Notification). A notification is a bonus on top of what the action did (the
 * invitation, the answer, the report e-mail): notify and notifyAdmins never throw into the caller, they log and go on.
 */

/**
 * The rows a notification is about. Give every one that applies: the notification goes with them (its snapshot names
 * them), so an account deletion leaves nothing of the member in somebody else's bell.
 */
export interface NotificationRefs {
  /** Who caused it: the coach who invited, the member who answered, reported or blocked */
  actorId?: string | null;
  /** The other account it is about, for the admins: the coach reported or blocked */
  subjectId?: string | null;
  programId?: string | null;
}

const refColumns = (refs: NotificationRefs) => ({
  actorId: refs.actorId ?? null,
  subjectId: refs.subjectId ?? null,
  programId: refs.programId ?? null,
});

/**
 * Kinds where an unread notification from the same person about the same program comes back to the top (with the
 * latest names) instead of a second one: a coach who sends the same program twice. A report is never merged: each
 * one, with its own reason, reaches the admins.
 */
const MERGED_KINDS: readonly NotificationKind[] = [
  "program_invited",
  "program_added",
  "program_accepted",
  "program_declined",
  "coach_blocked",
];

function cleanData<K extends NotificationKind>(kind: K, data: NotificationDataInput<K>): Prisma.InputJsonValue | null {
  const parsed = NOTIFICATION_DATA_SCHEMAS[kind].safeParse(data);
  if (parsed.success) return parsed.data as Prisma.InputJsonValue;
  console.error(`[notifications] ${kind} not written: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`);
  return null;
}

/**
 * Tells one account (a member, a coach) what happened. Nobody is told about what they did themselves. Returns whether
 * a notification was written.
 */
export async function notify<K extends NotificationKind>(
  recipientId: string,
  kind: K,
  data: NotificationDataInput<K>,
  refs: NotificationRefs = {},
): Promise<boolean> {
  try {
    if (!recipientId || (refs.actorId && refs.actorId === recipientId)) return false;
    const clean = cleanData(kind, data);
    if (clean === null) return false;
    const columns = refColumns(refs);
    if (MERGED_KINDS.includes(kind)) {
      const same = await prisma.notification.findFirst({
        where: { userId: recipientId, kind, ...columns, readAt: null },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      if (same) {
        await prisma.notification.update({ where: { id: same.id }, data: { data: clean, createdAt: new Date() } });
        return true;
      }
    }
    await prisma.notification.create({ data: { userId: recipientId, kind, data: clean, ...columns } });
    return true;
  } catch (error) {
    console.error(`[notifications] ${kind} not written`, error instanceof Error ? error.message : error);
    return false;
  }
}

/**
 * Tells every admin account (a report, a block), each with its own read mark. Neither the account that caused it nor
 * the one it is about is told, should they be admins too: a coach who is an admin never learns who reported or blocked
 * them, nor why. As in notify(), a merged kind still unread from the same person about the same account comes back to
 * the top instead of a second one (a member blocking and unblocking in a loop). Returns how many were told.
 */
export async function notifyAdmins<K extends NotificationKind>(
  kind: K,
  data: NotificationDataInput<K>,
  refs: NotificationRefs = {},
): Promise<number> {
  try {
    const clean = cleanData(kind, data);
    if (clean === null) return 0;
    const excluded = [refs.actorId, refs.subjectId].filter((id): id is string => Boolean(id));
    const admins = await prisma.user.findMany({
      where: { role: "admin", ...(excluded.length > 0 ? { id: { notIn: excluded } } : {}) },
      select: { id: true },
    });
    if (admins.length === 0) return 0;
    const columns = refColumns(refs);
    let fresh = admins.map((admin) => admin.id);
    if (MERGED_KINDS.includes(kind)) {
      const same = await prisma.notification.findMany({
        where: { userId: { in: fresh }, kind, ...columns, readAt: null },
        select: { id: true, userId: true },
      });
      if (same.length > 0) {
        await prisma.notification.updateMany({
          where: { id: { in: same.map((row) => row.id) } },
          data: { data: clean, createdAt: new Date() },
        });
        const merged = new Set(same.map((row) => row.userId));
        fresh = fresh.filter((id) => !merged.has(id));
      }
    }
    if (fresh.length > 0) {
      await prisma.notification.createMany({ data: fresh.map((userId) => ({ userId, kind, data: clean, ...columns })) });
    }
    return admins.length;
  } catch (error) {
    console.error(`[notifications] ${kind} not written for the admins`, error instanceof Error ? error.message : error);
    return 0;
  }
}

/** The bell was opened ("all") or some items were: they are marked read (only the account's own). Returns how many changed. */
export async function markNotificationsRead(userId: string, ids: readonly string[] | "all", now = new Date()): Promise<number> {
  if (ids !== "all" && ids.length === 0) return 0;
  const { count } = await prisma.notification.updateMany({
    where: { userId, readAt: null, ...(ids === "all" ? {} : { id: { in: [...ids] } }) },
    data: { readAt: now },
  });
  return count;
}

/**
 * What a notification announced is done elsewhere (the member answered the invitation on the program's page): its
 * unread notifications about that program are marked read. Never throws.
 */
export async function markNotificationsReadAbout(
  userId: string,
  about: { kinds: readonly NotificationKind[]; programId: string },
  now = new Date(),
): Promise<void> {
  try {
    await prisma.notification.updateMany({
      where: { userId, readAt: null, kind: { in: [...about.kinds] }, programId: about.programId },
      data: { readAt: now },
    });
  } catch (error) {
    console.error("[notifications] not marked read", error instanceof Error ? error.message : error);
  }
}

/**
 * What notifications announced was taken back (an invitation withdrawn by the coach, a coach the member blocked): the
 * account's notifications of it from that person are removed, read or not, since they would lead to an invitation or a
 * program that is no longer theirs. Never throws.
 */
export async function removeNotificationsFrom(
  userId: string,
  about: { kinds: readonly NotificationKind[]; actorId: string; programId?: string },
): Promise<void> {
  try {
    await prisma.notification.deleteMany({
      where: { userId, kind: { in: [...about.kinds] }, actorId: about.actorId, ...(about.programId ? { programId: about.programId } : {}) },
    });
  } catch (error) {
    console.error("[notifications] not removed", error instanceof Error ? error.message : error);
  }
}
