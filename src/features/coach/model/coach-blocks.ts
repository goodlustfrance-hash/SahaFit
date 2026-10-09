import { normalizeEmail } from "./program-invitations";

import type { PrismaClient } from "@prisma/client";

/**
 * A member blocks a coach (Google Play policy on user-generated content): the coach can no longer send them a program
 * (send-program.action.ts says nothing to the coach, the invitation just never arrives), their invitations waiting for
 * the member go, and the member leaves the coach's programs, so the coach no longer counts them as a student nor
 * receives their AI coach alerts (ai-coach/server/signals.server.ts). The member can unblock from their profile; the
 * programs left are not given back. A new block is told to every admin in the bell (coach-moderation.action.ts).
 */

type Db = Pick<PrismaClient, "coachBlock" | "programInvitation" | "userProgramEnrollment" | "program" | "user" | "$transaction">;

export async function blockCoach(
  db: Db,
  member: { id: string; email: string },
  coachId: string,
): Promise<{ status: "blocked"; leftPrograms: number; created: boolean; coach: { id: string; name: string } } | { status: "not_found" }> {
  if (coachId === member.id) return { status: "not_found" };
  const coach = await db.user.findUnique({ where: { id: coachId }, select: { id: true, firstName: true, lastName: true, name: true } });
  if (!coach) return { status: "not_found" };

  const enrollments = await db.userProgramEnrollment.findMany({
    where: { userId: member.id, program: { ownerId: coachId } },
    select: { id: true, programId: true },
  });
  const [block] = await db.$transaction([
    // Inserted only when missing (ON CONFLICT DO NOTHING): `created` says whether this request made the block, so that a
    // second tap or a retry tells the admins nothing twice (coach-notifications.server.ts)
    db.coachBlock.createMany({ data: [{ memberId: member.id, coachId }], skipDuplicates: true }),
    db.programInvitation.deleteMany({ where: { coachId, email: normalizeEmail(member.email) } }),
    // Their progress in these programs goes with the enrollments (cascade)
    db.userProgramEnrollment.deleteMany({ where: { id: { in: enrollments.map((enrollment) => enrollment.id) } } }),
    ...enrollments.map((enrollment) =>
      db.program.updateMany({
        where: { id: enrollment.programId, participantCount: { gt: 0 } },
        data: { participantCount: { decrement: 1 } },
      }),
    ),
  ]);
  return {
    status: "blocked",
    leftPrograms: enrollments.length,
    created: (block as { count?: number } | undefined)?.count === 1,
    coach: { id: coach.id, name: `${coach.firstName ?? ""} ${coach.lastName ?? ""}`.trim() || coach.name },
  };
}

export async function unblockCoach(db: Pick<PrismaClient, "coachBlock">, memberId: string, coachId: string): Promise<boolean> {
  const { count } = await db.coachBlock.deleteMany({ where: { memberId, coachId } });
  return count > 0;
}

/** The member blocked this coach. */
export async function hasBlocked(db: Pick<PrismaClient, "coachBlock">, memberId: string, coachId: string): Promise<boolean> {
  const block = await db.coachBlock.findUnique({ where: { memberId_coachId: { memberId, coachId } }, select: { id: true } });
  return block !== null;
}

export interface BlockedCoach {
  coachId: string;
  name: string;
  blockedAt: Date;
}

/** The coaches this member blocked, newest first, for their profile. */
export async function blockedCoachesOf(db: Pick<PrismaClient, "coachBlock">, memberId: string): Promise<BlockedCoach[]> {
  const blocks = await db.coachBlock.findMany({
    where: { memberId },
    orderBy: { createdAt: "desc" },
    select: { coachId: true, createdAt: true, coach: { select: { firstName: true, lastName: true, name: true } } },
  });
  return blocks.map(({ coachId, createdAt, coach }) => ({
    coachId,
    name: `${coach.firstName ?? ""} ${coach.lastName ?? ""}`.trim() || coach.name,
    blockedAt: createdAt,
  }));
}
