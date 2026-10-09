import { AnnouncementEmail } from "@emails/AnnouncementEmail";

import { absoluteAnnouncementLink, announcementEmailPlainText, announcementEmailSubject } from "../model/announcement-email-texts";
import { announcementPushUrl, localizeAnnouncement, parseAnnouncementContent } from "../model/announcement";
import { listUnsubscribeHeaders, unsubscribeUrl } from "./news-email.server";

import type { AnnouncementStatus, Prisma } from "@prisma/client";
import type { AnnouncementContent } from "../model/announcement";

import { getServerUrl } from "@/shared/lib/server-url";
import { prisma } from "@/shared/lib/prisma";
import { sendEmail } from "@/shared/lib/mail/sendEmail";
import { preferredLocale } from "@/shared/constants/locale-preference";
import { SiteConfig } from "@/shared/config/site-config";
import { sendPushToUsers } from "@/features/push/server/push.server";
import { env } from "@/env";

/**
 * Sends a published announcement by push (every member with a browser or an Android phone that accepted
 * notifications; the iOS 1.0 app has none) and by e-mail (only the members who turned on "Recevoir les nouveautés par
 * e-mail"), as the admin asked at publication.
 *
 * - Batches, members by id: the cursor of each channel says who was handled, so a sending cut by the function's time
 *   limit (or by unpublishing) goes on where it stopped when it is started again (continueAnnouncementDeliveryAction).
 * - Never twice: a batch is claimed (cursor moved, compare-and-set) before it is sent, so two runs never send the same
 *   batch, and a run stopped in the middle of one loses the rest of it rather than sending it again. No batch is
 *   started without the time to finish it.
 * - The e-mail server refusing every message of a batch (down, wrong credentials) gives the batch back unsent and stops:
 *   the admin tries again later. A refused address only counts as failed.
 * - Every e-mail has a time limit (the transport's own, SMTP_TIMEOUTS, and EMAIL_SEND_MS over it), and a batch starts
 *   no e-mail it has not the time to finish, nor any after the server stopped answering: a batch ends within
 *   EMAIL_BATCH_MS, and the members it did not try are given back for the next one.
 */

const PUSH_BATCH = 200;
const EMAIL_BATCH = 20;
const EMAIL_CONCURRENCY = 4;
/** Time a batch may take; none is started with less left before the deadline */
const PUSH_BATCH_MS = 15_000;
const EMAIL_BATCH_MS = 25_000;
/**
 * The longest an e-mail may take: above the transport's timeouts (a server that does not answer fails at the
 * connection, after 10 s), so this one only stops a server that answers too slowly. None is started with less than
 * this left in its batch's time.
 */
const EMAIL_SEND_MS = 15_000;
/** Default budget of a call: the admin page's actions run within 60 s */
const DEFAULT_BUDGET_MS = 40_000;

/** Errors of the connection to the e-mail server (nodemailer codes), as opposed to one address refused */
const TRANSPORT_ERRORS = new Set([
  "ECONNECTION",
  "ETIMEDOUT",
  "ESOCKET",
  "EAUTH",
  "EDNS",
  "ECONNREFUSED",
  "ECONNRESET",
  "ETLS",
  "EPROTOCOL",
]);

export type EmailBlock = "smtp_not_configured" | "smtp_failing" | null;

export interface DeliveryProgress {
  id: string;
  status: AnnouncementStatus;
  push: { requested: boolean; done: boolean; sent: number };
  email: { requested: boolean; done: boolean; sent: number; failed: number; blocked: EmailBlock };
  /** Everything asked was sent (true too when nothing was asked) */
  done: boolean;
}

const deliverySelect = {
  id: true,
  status: true,
  kind: true,
  content: true,
  linkUrl: true,
  imageUrl: true,
  eventAt: true,
  eventPlace: true,
  pushRequestedAt: true,
  pushCursor: true,
  pushSentCount: true,
  pushSentAt: true,
  emailRequestedAt: true,
  emailCursor: true,
  emailSentCount: true,
  emailFailedCount: true,
  emailSentAt: true,
} as const satisfies Prisma.AnnouncementSelect;

type DeliveryRow = Prisma.AnnouncementGetPayload<{ select: typeof deliverySelect }>;

const load = (id: string) => prisma.announcement.findUnique({ where: { id }, select: deliverySelect });

export function toProgress(row: DeliveryRow, blocked: EmailBlock = null): DeliveryProgress {
  const pushDone = !row.pushRequestedAt || row.pushSentAt !== null;
  const emailDone = !row.emailRequestedAt || row.emailSentAt !== null;
  return {
    id: row.id,
    status: row.status,
    push: { requested: row.pushRequestedAt !== null, done: pushDone, sent: row.pushSentCount },
    email: {
      requested: row.emailRequestedAt !== null,
      done: emailDone,
      sent: row.emailSentCount,
      failed: row.emailFailedCount,
      blocked: emailDone ? null : blocked,
    },
    done: pushDone && emailDone,
  };
}

/** Where the sending of an announcement stands (admin page), null when it does not exist. */
export async function deliveryProgress(id: string): Promise<DeliveryProgress | null> {
  const row = await load(id);
  return row ? toProgress(row, row.emailRequestedAt && !row.emailSentAt && !env.SMTP_HOST ? "smtp_not_configured" : null) : null;
}

/** Accounts that may receive it: not banned (or the ban is over) */
const notBanned = (now: Date): Prisma.UserWhereInput => ({ OR: [{ banned: null }, { banned: false }, { banExpires: { lt: now } }] });
const after = (cursor: string | null): Prisma.UserWhereInput => (cursor ? { id: { gt: cursor } } : {});

/**
 * Sends what is left of the announcement's push and e-mail until `deadline` (a Date.now() value), then says where it
 * stands. Call it again while `done` is false (and nothing is `blocked`): it goes on from where it stopped.
 */
export async function deliverAnnouncement(
  id: string,
  { deadline = Date.now() + DEFAULT_BUDGET_MS }: { deadline?: number } = {},
): Promise<DeliveryProgress | null> {
  let blocked: EmailBlock = null;
  for (;;) {
    const row = await load(id);
    if (!row) return null;
    if (row.status !== "published") return toProgress(row, blocked);
    const left = deadline - Date.now();

    if (row.pushRequestedAt && !row.pushSentAt) {
      if (left < PUSH_BATCH_MS) return toProgress(row, blocked);
      await pushBatch(row);
      continue;
    }

    if (row.emailRequestedAt && !row.emailSentAt && blocked === null) {
      // Without an e-mail server nothing can leave: nothing is used up, the sending waits for one
      if (!env.SMTP_HOST) blocked = "smtp_not_configured";
      else if (left < EMAIL_BATCH_MS) return toProgress(row, blocked);
      else if ((await emailBatch(row)) === "failing") blocked = "smtp_failing";
      continue;
    }

    return toProgress(row, blocked);
  }
}

/** The members of a batch per language, so that each language gets one push call. */
function byLocale<T extends { id: string; locale: string | null }>(members: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const member of members) {
    const locale = preferredLocale(member.locale);
    groups.set(locale, [...(groups.get(locale) ?? []), member]);
  }
  return groups;
}

async function pushBatch(row: DeliveryRow): Promise<void> {
  const now = new Date();
  const members = await prisma.user.findMany({
    where: {
      AND: [after(row.pushCursor), notBanned(now), { OR: [{ pushSubscriptions: { some: {} } }, { nativePushTokens: { some: {} } }] }],
    },
    orderBy: { id: "asc" },
    take: PUSH_BATCH,
    select: { id: true, locale: true },
  });
  if (members.length === 0) {
    await prisma.announcement.updateMany({ where: { id: row.id, pushSentAt: null }, data: { pushSentAt: now } });
    return;
  }
  // Claimed before sending: another run that read the same cursor finds it moved and sends nothing
  const claimed = await prisma.announcement.updateMany({
    where: { id: row.id, status: "published", pushSentAt: null, pushCursor: row.pushCursor },
    data: { pushCursor: members[members.length - 1].id },
  });
  if (claimed.count === 0) return;

  const content = parseAnnouncementContent(row.content);
  let sent = 0;
  for (const [locale, group] of byLocale(members)) {
    const text = localizeAnnouncement(content, locale);
    sent += await sendPushToUsers(
      group.map((member) => member.id),
      // One per announcement on a device: sent again by mistake, it would replace the first instead of stacking
      { title: text.title, body: text.body, url: announcementPushUrl(locale), tag: `announcement-${row.id}` },
    );
  }
  await prisma.announcement.update({
    where: { id: row.id },
    data: { pushSentCount: { increment: sent }, ...(members.length < PUSH_BATCH ? { pushSentAt: new Date() } : {}) },
  });
}

/**
 * Runs `task` on the items in their order, `limit` at a time, starting each one only while `canStart()` says so. Returns
 * the results of the items started: always the first ones of the list.
 */
async function inPool<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>, canStart: () => boolean = () => true): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length && canStart()) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results.slice(0, next);
}

/**
 * "transport": the server could not be reached (nothing left). "timeout": given up after EMAIL_SEND_MS, the e-mail may
 * still leave, so it counts as failed and is never given back (never sent twice).
 */
type EmailOutcome = "sent" | "refused" | "transport" | "timeout";

async function within(ms: number, send: Promise<EmailOutcome>): Promise<EmailOutcome> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<EmailOutcome>((resolve) => {
    timer = setTimeout(() => resolve("timeout"), ms);
  });
  try {
    return await Promise.race([send, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function emailBatch(row: DeliveryRow): Promise<"ok" | "failing"> {
  const now = new Date();
  const members = await prisma.user.findMany({
    where: { AND: [after(row.emailCursor), { newsEmailOptIn: true, emailVerified: true }, notBanned(now)] },
    orderBy: { id: "asc" },
    take: EMAIL_BATCH,
    select: { id: true, email: true, locale: true },
  });
  if (members.length === 0) {
    await prisma.announcement.updateMany({ where: { id: row.id, emailSentAt: null }, data: { emailSentAt: now } });
    return "ok";
  }
  const claimedCursor = members[members.length - 1].id;
  const claimed = await prisma.announcement.updateMany({
    where: { id: row.id, status: "published", emailSentAt: null, emailCursor: row.emailCursor },
    data: { emailCursor: claimedCursor },
  });
  if (claimed.count === 0) return "ok";

  const content = parseAnnouncementContent(row.content);
  const base = getServerUrl();
  const batchDeadline = Date.now() + EMAIL_BATCH_MS;
  let serverFailing = false;
  // After an e-mail that found the server unreachable or too slow, the next ones would only wait as long: none starts
  const outcomes = await inPool(
    members,
    EMAIL_CONCURRENCY,
    async (member) => {
      const outcome = await within(EMAIL_SEND_MS, sendOne(row, content, member, base));
      if (outcome === "transport" || outcome === "timeout") serverFailing = true;
      return outcome;
    },
    () => !serverFailing && batchDeadline - Date.now() >= EMAIL_SEND_MS,
  );
  const sent = outcomes.filter((outcome) => outcome === "sent").length;
  const failed = outcomes.length - sent;

  if (sent === 0 && outcomes.every((outcome) => outcome === "transport")) {
    // Nothing of the batch left: it is given back, to be sent once the server answers again
    await prisma.announcement.updateMany({ where: { id: row.id, emailCursor: claimedCursor }, data: { emailCursor: row.emailCursor } });
    console.error(`[announcements] e-mail server unreachable: sending of ${row.id} paused`);
    return "failing";
  }
  const triedAll = outcomes.length === members.length;
  if (!triedAll) {
    // The members not tried (the end of the batch) go back for the next one, unless another run already went past them:
    // they are then left out rather than risk an e-mail twice
    await prisma.announcement.updateMany({
      where: { id: row.id, emailCursor: claimedCursor },
      data: { emailCursor: members[outcomes.length - 1].id },
    });
  }
  await prisma.announcement.update({
    where: { id: row.id },
    data: {
      emailSentCount: { increment: sent },
      emailFailedCount: { increment: failed },
      ...(triedAll && members.length < EMAIL_BATCH ? { emailSentAt: new Date() } : {}),
    },
  });
  if (serverFailing && sent === 0) {
    console.error(`[announcements] e-mail server not answering: sending of ${row.id} paused`);
    return "failing";
  }
  return "ok";
}

async function sendOne(
  row: DeliveryRow,
  content: AnnouncementContent,
  member: { id: string; email: string; locale: string | null },
  base: string,
): Promise<EmailOutcome> {
  const text = localizeAnnouncement(content, member.locale);
  const unsubscribe = unsubscribeUrl(member.id, base);
  const linkUrl = absoluteAnnouncementLink(row.linkUrl, base, member.locale);
  const shared = {
    locale: member.locale,
    kind: row.kind,
    title: text.title,
    body: text.body,
    eventAt: row.eventAt,
    eventPlace: row.eventPlace,
    linkUrl,
  };
  try {
    await sendEmail({
      from: SiteConfig.email.from,
      to: member.email,
      subject: announcementEmailSubject(member.locale, row.kind, text.title),
      text: announcementEmailPlainText({ ...shared, unsubscribeUrl: unsubscribe }),
      react: AnnouncementEmail({ ...shared, textLang: text.lang, imageUrl: row.imageUrl, unsubscribeUrl: unsubscribe }),
      // The mailbox's own "Unsubscribe" button (one click, RFC 8058)
      headers: listUnsubscribeHeaders(unsubscribe),
    });
    return "sent";
  } catch (error) {
    const code = (error as { code?: string }).code;
    return code && TRANSPORT_ERRORS.has(code) ? "transport" : "refused";
  }
}
