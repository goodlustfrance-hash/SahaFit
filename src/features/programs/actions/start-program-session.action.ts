"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

import { notBannedOwnerWhere } from "../lib/banned-owner";

import { prisma } from "@/shared/lib/prisma";
import { programSessionGate } from "@/features/billing/server/program-access.server";
import { auth } from "@/features/auth/lib/better-auth";

export async function startProgramSession(enrollmentId: string, sessionId: string) {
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

  // Verify enrollment belongs to user. A banned coach's program is not found, as on its page: its sessions stay hidden
  const enrollment = await prisma.userProgramEnrollment.findFirst({
    where: {
      id: enrollmentId,
      userId,
      program: notBannedOwnerWhere(new Date()),
    },
    include: {
      program: true,
    },
  });

  if (!enrollment) {
    throw new Error("Enrollment not found");
  }

  // Joined while it was free, or while Premium: the sessions of a Premium program need Premium
  const gate = await programSessionGate(userId, enrollment.program);
  if (gate !== "ok") return { sessionProgress: null, isNew: false, locked: gate };

  // Check if session already started
  const existingProgress = await prisma.userSessionProgress.findUnique({
    where: {
      enrollmentId_sessionId: {
        enrollmentId,
        sessionId,
      },
    },
  });

  if (existingProgress) {
    return { sessionProgress: existingProgress, isNew: false, locked: null };
  }

  // Get session details to update current week/session
  const programSession = await prisma.programSession.findUnique({
    where: { id: sessionId },
    include: {
      week: true,
      exercises: {
        include: {
          exercise: {
            include: {
              attributes: {
                include: {
                  attributeName: true,
                  attributeValue: true,
                },
              },
            },
          },
          suggestedSets: {
            orderBy: { setIndex: "asc" },
          },
        },
        orderBy: { order: "asc" },
      },
    },
  });

  // A session of this program only: another program's session would move this enrollment to its position
  if (!programSession || programSession.week.programId !== enrollment.programId) {
    throw new Error("Session not found");
  }

  // Create session progress
  const sessionProgress = await prisma.userSessionProgress.create({
    data: {
      enrollmentId,
      sessionId,
    },
  });

  // Update enrollment current position
  await prisma.userProgramEnrollment.update({
    where: { id: enrollmentId },
    data: {
      currentWeek: programSession.week.weekNumber,
      currentSession: programSession.sessionNumber,
    },
  });

  revalidatePath(`/programs/${enrollment.program.slug}`);

  return {
    sessionProgress,
    isNew: true,
    sessionData: programSession,
    locked: null,
  };
}
