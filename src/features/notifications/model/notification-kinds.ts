import { z } from "zod";

import type { NotificationKind } from "@prisma/client";

/**
 * The bell's notifications (Notification in prisma/schema.prisma): what each kind keeps of the moment it was written
 * (`data`) and where it leads. The sentence itself is written by the bell in the reader's language from the kind and
 * this snapshot, so a coach who renames their program later does not change what an old notification said, and a
 * member who reads the app in Arabic gets Arabic.
 *
 * - program_invited (member): a coach invites them to follow a program; leads to the program, where they answer.
 * - program_added (member): a coach sent them a new program they already follow (enrolled directly).
 * - program_accepted / program_declined (coach): the member answered the coach's invitation.
 * - program_reported (every admin): a member reported a coach's program, with the reason if any.
 * - coach_blocked (every admin): a member blocked a coach.
 */

/** Names, titles and the reason as they are shown: one line, cut to their length. */
const line = (max: number) =>
  z
    .string()
    .transform((value) => value.replace(/\s+/g, " ").trim().slice(0, max))
    .pipe(z.string().min(1));

const NAME = line(80);
const TITLE = line(120);
const SLUG = z.string().trim().min(1).max(200);
const ID = z.string().trim().min(1).max(64);
/** The member's reason for a report: optional, kept with its line breaks (the admin reads it whole) */
const REASON = z
  .string()
  .optional()
  .transform((value) => value?.trim().slice(0, 500) || undefined);

export const NOTIFICATION_DATA_SCHEMAS = {
  program_invited: z.object({ coachName: NAME, programTitle: TITLE, programSlug: SLUG }),
  program_added: z.object({ coachName: NAME, programTitle: TITLE, programSlug: SLUG }),
  program_accepted: z.object({ memberName: NAME, programTitle: TITLE, programSlug: SLUG }),
  program_declined: z.object({ memberName: NAME, programTitle: TITLE, programSlug: SLUG }),
  program_reported: z.object({ memberName: NAME, programTitle: TITLE, coachName: NAME, coachId: ID, reason: REASON }),
  coach_blocked: z.object({ memberName: NAME, coachName: NAME, coachId: ID }),
} as const satisfies Record<NotificationKind, z.ZodTypeAny>;

export const NOTIFICATION_KINDS = Object.keys(NOTIFICATION_DATA_SCHEMAS) as NotificationKind[];

/** What the caller gives for a kind (names may be long or padded: they are cleaned) */
export type NotificationDataInput<K extends NotificationKind> = z.input<(typeof NOTIFICATION_DATA_SCHEMAS)[K]>;
/** What is stored and sent to the bell */
export type NotificationData<K extends NotificationKind> = z.output<(typeof NOTIFICATION_DATA_SCHEMAS)[K]>;

/** The kinds that go to every admin (notifyAdmins) rather than to one member or coach */
export const ADMIN_NOTIFICATION_KINDS: readonly NotificationKind[] = ["program_reported", "coach_blocked"];

export function isNotificationKind(value: unknown): value is NotificationKind {
  return typeof value === "string" && Object.hasOwn(NOTIFICATION_DATA_SCHEMAS, value);
}

/** The cleaned data of a kind, or null when it does not fit (a stored row from an older shape is then not shown). */
export function parseNotificationData<K extends NotificationKind>(kind: K, raw: unknown): NotificationData<K> | null {
  const parsed = NOTIFICATION_DATA_SCHEMAS[kind].safeParse(raw);
  return parsed.success ? (parsed.data as NotificationData<K>) : null;
}

/**
 * Where a notification leads, as a path of the site without the language (the bell's links work that way: the locale
 * comes from the visitor's cookie). The member answers an invitation on the program's page; the admins handle the
 * coach from the coach's admin page (ban, programs).
 */
export function notificationHref<K extends NotificationKind>(kind: K, data: NotificationData<K>): string {
  switch (kind) {
    case "program_invited":
    case "program_added":
    case "program_accepted":
    case "program_declined":
      return `/programs/${encodeURIComponent((data as NotificationData<"program_invited">).programSlug)}`;
    case "program_reported":
    case "coach_blocked":
      return `/admin/users/${encodeURIComponent((data as NotificationData<"coach_blocked">).coachId)}`;
    default:
      return "/";
  }
}

/** The name shown for an account, as everywhere else in the app: first and last name, else the name, else the e-mail. */
export function personName(user: {
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  email?: string | null;
}): string {
  return `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || user.name?.trim() || user.email?.trim() || "SahaFit";
}
