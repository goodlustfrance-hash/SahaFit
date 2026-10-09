import type { ReportedProgram } from "@/features/coach/server/coach-report.server";
import type { AnsweredInvitation } from "@/features/coach/model/program-invitations";

import { prisma } from "@/shared/lib/prisma";
import { markNotificationsReadAbout, notify, notifyAdmins, removeNotificationsFrom } from "@/features/notifications/server/notify.server";
import { personName } from "@/features/notifications/model/notification-kinds";
import { SlidingWindowLimiter } from "@/features/fridge/server/fridge-rate-limit";

/**
 * What the coach features put in the bell (notifications/server/notify.server.ts). Each one is called once what it is
 * about is written (the invitation, the answer, the block), by the request that wrote it. None of them throws: a
 * notification that cannot be written is logged, and the invitation, the answer or the block stays done.
 */

/** An account as the session and the database give it: the bell shows its first and last name, else its name or e-mail. */
export interface NamedAccount {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  email?: string | null;
}

export interface SentProgram {
  id: string;
  slug: string;
  title: string;
}

/**
 * A coach sent a program to a member who has an account: an invitation to answer on the program's page, or, when the
 * member already follows it, a program sent to them again. A second send still unread moves the same notification up.
 */
export async function notifyProgramSent(
  memberId: string,
  coach: NamedAccount,
  program: SentProgram,
  { enrolled }: { enrolled: boolean },
): Promise<void> {
  await notify(
    memberId,
    enrolled ? "program_added" : "program_invited",
    { coachName: personName(coach), programTitle: program.title, programSlug: program.slug },
    { actorId: coach.id, programId: program.id },
  );
}

/**
 * The member answered a coach's invitation (on the invitation card, or by joining the program from its page): the
 * coach is told, and the member's own notification of that invitation no longer waits in their bell.
 */
export async function notifyInvitationAnswered(member: NamedAccount, answer: "accepted" | "declined", invitation: AnsweredInvitation): Promise<void> {
  const { program } = invitation;
  await notify(
    invitation.coachId,
    answer === "accepted" ? "program_accepted" : "program_declined",
    { memberName: personName(member), programTitle: program.title, programSlug: program.slug },
    { actorId: member.id, programId: program.id },
  );
  await markNotificationsReadAbout(member.id, { kinds: ["program_invited"], programId: program.id });
}

/** A member reported a coach's program: every admin is told, with the reason. Returns how many admins were told. */
export async function notifyProgramReported(member: NamedAccount, program: ReportedProgram, reason?: string): Promise<number> {
  return notifyAdmins(
    "program_reported",
    {
      memberName: personName(member),
      programTitle: program.title,
      coachName: program.coach.name,
      coachId: program.coach.id,
      reason: reason?.trim() || undefined,
    },
    { actorId: member.id, subjectId: program.coach.id, programId: program.id },
  );
}

/**
 * A coach withdrew an invitation not answered yet: the member's "invites you" no longer waits in their bell (it would
 * lead to a program without the invitation). The invitation names an e-mail address: the member is its account.
 */
export async function notifyInvitationWithdrawn(invitation: { email: string; programId: string; coachId: string }): Promise<void> {
  try {
    const member = await prisma.user.findFirst({
      where: { email: { equals: invitation.email, mode: "insensitive" } },
      select: { id: true },
    });
    if (!member) return;
    await removeNotificationsFrom(member.id, { kinds: ["program_invited"], actorId: invitation.coachId, programId: invitation.programId });
  } catch (error) {
    console.error("[notifications] withdrawn invitation not cleared", error instanceof Error ? error.message : error);
  }
}

/**
 * A member blocked a coach: the coach's invitations went, and the member left the coach's programs, so what the coach
 * sent no longer waits in the member's bell.
 */
export async function clearBlockedCoachNotifications(memberId: string, coachId: string): Promise<void> {
  await removeNotificationsFrom(memberId, { kinds: ["program_invited", "program_added"], actorId: coachId });
}

/**
 * Blocks told to the admins, per member and per hour: blocking and unblocking in a loop, or blocking any account id
 * one after the other, must not fill their bells (the blocks themselves are never limited)
 */
export const coachBlockedNoticeLimiter = new SlidingWindowLimiter(10);

/**
 * A member blocked a coach (a new block: the caller does not call it for a block that already existed). Returns how many
 * admins were told (0 past the member's hourly limit).
 */
export async function notifyCoachBlocked(member: NamedAccount, coach: { id: string; name: string }): Promise<number> {
  if (!coachBlockedNoticeLimiter.take(member.id)) {
    console.info("[notifications] coach_blocked not told: hourly limit of the member reached");
    return 0;
  }
  return notifyAdmins(
    "coach_blocked",
    { memberName: personName(member), coachName: coach.name, coachId: coach.id },
    { actorId: member.id, subjectId: coach.id },
  );
}
