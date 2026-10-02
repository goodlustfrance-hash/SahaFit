import { prisma } from "@/shared/lib/prisma";

/**
 * The students of a coach, counted for the student limit of their plan (billing/model/plans.ts): the members enrolled
 * in one of the coach's programs (invitation accepted or joined by link), plus the e-mail addresses invited that have
 * not answered yet (an invitation keeps a seat until it is accepted or declined).
 */

interface Students {
  userIds: Set<string>;
  /** E-mails of the enrolled members. */
  enrolledEmails: Set<string>;
  /** E-mails invited that no enrolled member has (the invitations not answered yet). */
  pendingEmails: Set<string>;
}

async function studentsOf(coachId: string): Promise<Students> {
  const [enrollments, invitations] = await Promise.all([
    prisma.userProgramEnrollment.findMany({
      where: { program: { ownerId: coachId }, userId: { not: coachId } },
      select: { userId: true, user: { select: { email: true } } },
      distinct: ["userId"],
    }),
    prisma.programInvitation.findMany({ where: { coachId }, select: { email: true }, distinct: ["email"] }),
  ]);
  const userIds = new Set(enrollments.map((enrollment) => enrollment.userId));
  const enrolledEmails = new Set(enrollments.map((enrollment) => enrollment.user.email.toLowerCase()));
  const invited = invitations.map((invitation) => invitation.email.toLowerCase());
  const pendingEmails = new Set(invited.filter((email) => !enrolledEmails.has(email)));
  return { userIds, enrolledEmails, pendingEmails };
}

/** Number of distinct students (a member and their pending invitation count once). */
export async function countStudents(coachId: string): Promise<number> {
  const { userIds, pendingEmails } = await studentsOf(coachId);
  return userIds.size + pendingEmails.size;
}

/** The member (by id or e-mail) already takes a seat of this coach: adding a program for them needs no new seat. */
export async function isStudentOf(coachId: string, who: { userId?: string | null; email?: string | null }): Promise<boolean> {
  const { userIds, enrolledEmails, pendingEmails } = await studentsOf(coachId);
  const email = who.email?.trim().toLowerCase();
  return Boolean((who.userId && userIds.has(who.userId)) || (email && (enrolledEmails.has(email) || pendingEmails.has(email))));
}
