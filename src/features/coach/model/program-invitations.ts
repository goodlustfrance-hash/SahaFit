import { ProgramVisibility } from "@prisma/client";

import type { PrismaClient } from "@prisma/client";

import { notBannedOwnerWhere } from "@/features/programs/lib/banned-owner";

/**
 * A coach sends a program to an e-mail address: the invitation waits until the person answers it, whether the address
 * already has an account or not. Accepting enrolls them; declining forgets the invitation. Nobody becomes a member's
 * coach without their yes: a coach whose program a member follows may receive that member's AI coach alerts
 * (ai-coach/server/signals.server.ts). An invitation keeps a seat of the coach's plan until it is answered
 * (coach-seats.ts).
 */

type Db = Pick<PrismaClient, "programInvitation" | "userProgramEnrollment" | "program" | "$transaction">;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export async function recordProgramInvitation(db: Db, invitation: { email: string; programId: string; coachId: string }): Promise<void> {
  const email = normalizeEmail(invitation.email);
  await db.programInvitation.upsert({
    where: { email_programId: { email, programId: invitation.programId } },
    update: { coachId: invitation.coachId, createdAt: new Date() },
    create: { email, programId: invitation.programId, coachId: invitation.coachId },
  });
}

const programFields = {
  id: true,
  slug: true,
  slugEn: true,
  slugEs: true,
  slugPt: true,
  slugRu: true,
  slugZhCn: true,
  title: true,
  titleEn: true,
  titleEs: true,
  titlePt: true,
  titleRu: true,
  titleZhCn: true,
} as const;

export interface PendingInvitation {
  id: string;
  coachId: string;
  coachName: string;
  /** The program's slugs and titles, in every language (translations-mapper picks one). */
  program: {
    id: string;
    slug: string;
    slugEn: string | null;
    slugEs: string | null;
    slugPt: string | null;
    slugRu: string | null;
    slugZhCn: string | null;
    title: string;
    titleEn: string | null;
    titleEs: string | null;
    titlePt: string | null;
    titleRu: string | null;
    titleZhCn: string | null;
  };
}

/**
 * The invitations waiting for this person's answer, newest first: sent to their address, for a program still offered
 * (its owner not banned either), that they do not follow yet, by a coach they did not block (coach-blocks.ts).
 * `programId` narrows them to one program (its page).
 */
export async function pendingInvitationsFor(
  db: Pick<PrismaClient, "programInvitation">,
  user: { id: string; email: string },
  programId?: string,
): Promise<PendingInvitation[]> {
  const invitations = await db.programInvitation.findMany({
    where: {
      email: normalizeEmail(user.email),
      ...(programId ? { programId } : {}),
      program: {
        visibility: ProgramVisibility.PUBLISHED,
        isActive: true,
        enrollments: { none: { userId: user.id } },
        AND: [notBannedOwnerWhere(new Date())],
      },
      coach: { blockedBy: { none: { memberId: user.id } } },
    },
    select: {
      id: true,
      coachId: true,
      program: { select: programFields },
      coach: { select: { firstName: true, lastName: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return invitations.map(({ id, coachId, program, coach }) => ({
    id,
    coachId,
    coachName: `${coach.firstName ?? ""} ${coach.lastName ?? ""}`.trim() || coach.name,
    program,
  }));
}

/** What the coach is told of an answer (coach-notifications.server.ts): whose invitation it was, for which program. */
export interface AnsweredInvitation {
  coachId: string;
  program: { id: string; slug: string; title: string };
}

const answeredFields = { id: true, programId: true, coachId: true, program: { select: { slug: true, title: true } } } as const;

/**
 * The person accepts: they are enrolled in the program (once) and the invitation goes. Only theirs can be answered, and
 * not while the program's coach is banned (as enrollInProgram: nobody joins it until the ban ends; the invitation waits).
 * `answered` is null when another request answered the same invitation at the same moment (a double tap): only the
 * request that removed it tells the coach.
 */
export async function acceptProgramInvitation(
  db: Db,
  user: { id: string; email: string },
  invitationId: string,
): Promise<{ status: "accepted"; programId: string; answered: AnsweredInvitation | null } | { status: "not_found" }> {
  const invitation = await db.programInvitation.findFirst({
    where: { id: invitationId, email: normalizeEmail(user.email), program: notBannedOwnerWhere(new Date()) },
    select: answeredFields,
  });
  if (!invitation) return { status: "not_found" };

  const { programId } = invitation;
  const enrolled = await db.userProgramEnrollment.findUnique({ where: { userId_programId: { userId: user.id, programId } }, select: { id: true } });
  const results = await db.$transaction([
    ...(enrolled
      ? []
      : [
          db.userProgramEnrollment.create({ data: { userId: user.id, programId } }),
          db.program.update({ where: { id: programId }, data: { participantCount: { increment: 1 } } }),
        ]),
    db.programInvitation.deleteMany({ where: { id: invitation.id } }),
  ]);
  const removed = (results[results.length - 1] as { count?: number } | undefined)?.count ?? 0;
  return { status: "accepted", programId, answered: removed > 0 ? answeredFrom(invitation) : null };
}

/**
 * The person declines: the invitation goes (the coach's seat with it). Only theirs can be answered. Returns what was
 * declined, or null when there was nothing to decline (not theirs, or already answered).
 */
export async function declineProgramInvitation(
  db: Db,
  user: { id: string; email: string },
  invitationId: string,
): Promise<AnsweredInvitation | null> {
  const email = normalizeEmail(user.email);
  const invitation = await db.programInvitation.findFirst({ where: { id: invitationId, email }, select: answeredFields });
  if (!invitation) return null;
  const { count } = await db.programInvitation.deleteMany({ where: { id: invitationId, email } });
  return count > 0 ? answeredFrom(invitation) : null;
}

function answeredFrom(invitation: { programId: string; coachId: string; program: { slug: string; title: string } }): AnsweredInvitation {
  const { slug, title } = invitation.program;
  return { coachId: invitation.coachId, program: { id: invitation.programId, slug, title } };
}
