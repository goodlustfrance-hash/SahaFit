"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

import { notBannedOwnerWhere } from "../lib/banned-owner";

import { prisma } from "@/shared/lib/prisma";
import { setupAnalytics } from "@/shared/lib/analytics/server";
import { LogEvents } from "@/shared/lib/analytics/events";
import { notifyInvitationAnswered } from "@/features/coach/server/coach-notifications.server";
import { normalizeEmail } from "@/features/coach/model/program-invitations";
import { programEnrollGate } from "@/features/billing/server/program-access.server";
import { auth } from "@/features/auth/lib/better-auth";
import { env } from "@/env";

/**
 * Joins a program. A coach's program needs the member's yes to that coach (`acceptCoach`, sent once the consent text
 * was shown): without it, `locked` is "needs_consent" with the coach's name for that text.
 */
export async function enrollInProgram(programId: string, { acceptCoach = false }: { acceptCoach?: boolean } = {}) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    throw new Error("Unauthorized");
  }

  const userId = session.user?.id;

  if (!userId) {
    throw new Error("User not found");
  }

  // Check if already enrolled
  const existingEnrollment = await prisma.userProgramEnrollment.findUnique({
    where: {
      userId_programId: {
        userId,
        programId,
      },
    },
  });

  if (existingEnrollment) {
    return { enrollment: existingEnrollment, isNew: false, locked: null, coachName: null };
  }

  // Premium catalogue program, or a coach without a free seat: returned (a thrown message would not reach the client).
  // A banned coach's program is not found, as on its page.
  const program = await prisma.program.findUnique({
    where: { id: programId, AND: [notBannedOwnerWhere(new Date())] },
    select: { ownerId: true, level: true, owner: { select: { firstName: true, lastName: true, name: true } } },
  });
  if (!program) throw new Error("Program not found");
  const gate = await programEnrollGate(userId, program, { coachConsent: acceptCoach, email: session.user?.email });
  if (gate !== "ok") {
    const coachName = [program.owner?.firstName, program.owner?.lastName].filter(Boolean).join(" ").trim() || program.owner?.name || null;
    return { enrollment: null, isNew: false, locked: gate, coachName };
  }

  // Create new enrollment
  const enrollment = await prisma.userProgramEnrollment.create({
    data: {
      userId,
      programId,
    },
    include: {
      program: true,
    },
  });

  // An invitation to this program is answered by joining it: it no longer waits in the coach's list, and the coach is
  // told it was accepted (only by the request that removed it)
  if (program.ownerId && session.user?.email) {
    const { count } = await prisma.programInvitation.deleteMany({ where: { programId, email: normalizeEmail(session.user.email) } });
    if (count > 0) {
      await notifyInvitationAnswered(session.user, "accepted", {
        coachId: program.ownerId,
        program: { id: programId, slug: enrollment.program.slug, title: enrollment.program.title },
      });
    }
  }

  // Update participant count
  await prisma.program.update({
    where: { id: programId },
    data: {
      participantCount: {
        increment: 1,
      },
    },
  });

  revalidatePath(`/programs/${enrollment.program.slug}`);

  if (env.NEXT_PUBLIC_OPENPANEL_CLIENT_ID) {
    const analytics = await setupAnalytics({
      userId,
      fullName: `${session.user?.firstName} ${session.user?.lastName}`,
      email: session.user?.email,
    });

    analytics.track({
      event: LogEvents.EnrolledInProgram.name,
      channel: LogEvents.EnrolledInProgram.channel,
      properties: { programId },
    });
  }

  return { enrollment, isNew: true, locked: null, coachName: null };
}
