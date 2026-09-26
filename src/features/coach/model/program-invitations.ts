import type { PrismaClient } from "@prisma/client";

/**
 * A coach sends a program to an e-mail address that has no account yet: the invitation is kept, and whoever signs up
 * with that address finds the program in their programs ("Programs from my coach") without doing anything.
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

/** The programs sent to this person's address before they had an account: they are enrolled, the invitations go. */
export async function claimProgramInvitations(db: Db, user: { id: string; email: string }): Promise<number> {
  const invitations = await db.programInvitation.findMany({
    where: { email: normalizeEmail(user.email) },
    select: { id: true, programId: true },
  });
  if (invitations.length === 0) return 0;

  let enrolled = 0;
  for (const { programId } of invitations) {
    const existing = await db.userProgramEnrollment.findUnique({
      where: { userId_programId: { userId: user.id, programId } },
      select: { id: true },
    });
    if (existing) continue;
    await db.$transaction([
      db.userProgramEnrollment.create({ data: { userId: user.id, programId } }),
      db.program.update({ where: { id: programId }, data: { participantCount: { increment: 1 } } }),
    ]);
    enrolled++;
  }
  await db.programInvitation.deleteMany({ where: { id: { in: invitations.map((invitation) => invitation.id) } } });
  return enrolled;
}
