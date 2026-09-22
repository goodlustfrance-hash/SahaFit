import { headers } from "next/headers";
import { UserRole } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";
import { auth } from "@/features/auth/lib/better-auth";

async function getSessionUser() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  return session.user;
}

function assertOwnerOrAdmin(user: { role?: string | null; id: string }, program: { ownerId: string | null } | null) {
  if (!program) {
    throw new Error("Unauthorized");
  }

  if (user.role === UserRole.admin) {
    return;
  }

  if (program.ownerId === user.id) {
    return;
  }

  throw new Error("Unauthorized");
}

/** Admins can edit any program, the owner (generated/blank program) can edit their own. */
export async function assertCanEditProgram(programId: string) {
  const user = await getSessionUser();

  const program = await prisma.program.findUnique({
    where: { id: programId },
    select: { ownerId: true },
  });

  assertOwnerOrAdmin(user, program);

  return user;
}

export async function assertCanEditProgramByWeekId(weekId: string) {
  const user = await getSessionUser();

  const week = await prisma.programWeek.findUnique({
    where: { id: weekId },
    select: { program: { select: { ownerId: true } } },
  });

  assertOwnerOrAdmin(user, week?.program ?? null);

  return user;
}

export async function assertCanEditProgramBySessionId(sessionId: string) {
  const user = await getSessionUser();

  const session = await prisma.programSession.findUnique({
    where: { id: sessionId },
    select: { week: { select: { program: { select: { ownerId: true } } } } },
  });

  assertOwnerOrAdmin(user, session?.week.program ?? null);

  return user;
}

export async function assertCanEditProgramByExerciseId(programSessionExerciseId: string) {
  const user = await getSessionUser();

  const exercise = await prisma.programSessionExercise.findUnique({
    where: { id: programSessionExerciseId },
    select: { session: { select: { week: { select: { program: { select: { ownerId: true } } } } } } },
  });

  assertOwnerOrAdmin(user, exercise?.session.week.program ?? null);

  return user;
}
