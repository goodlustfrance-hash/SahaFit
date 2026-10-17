import { headers } from "next/headers";
import { UserRole } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";
import { isSahaFitImage } from "@/features/programs/lib/sahafit-image";
import { sahafitBlobHost } from "@/features/programs/lib/blob-store-host.server";
import { findObjectionableText } from "@/features/coach/model/objectionable-text";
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

const COLUMN_SUFFIXES = ["", "En", "Es", "Pt", "Ru", "ZhCn"];

/** The values of these fields in every language column of a program model (title, titleEn, titleEs...). */
export function inEveryLanguage(data: object, ...fields: string[]): string[] {
  const values = data as Record<string, unknown>;
  return fields
    .flatMap((field) => COLUMN_SUFFIXES.map((suffix) => values[`${field}${suffix}`]))
    .filter((value): value is string => typeof value === "string");
}

/**
 * The texts the owner of a program (a member or a coach) writes are read by the members who follow it: they go through
 * the word filter, and the save is refused when one has an objectionable word. An administrator's (the SahaFit
 * catalogue) are not checked.
 */
export function rejectsOwnerText(user: { role?: string | null }, texts: Array<string | null | undefined>): boolean {
  return user.role !== UserRole.admin && findObjectionableText(...texts) !== null;
}

/**
 * The pictures of a program (its cover, its coaches' photos) are shown to the members who follow it too: an owner keeps
 * the ones it has (the generator's covers, the coach's logo), leaves one empty, or picks one hosted by SahaFit
 * (sahafit-image.ts); any other address refuses the save. An administrator's are not checked.
 */
export function rejectsOwnerImages(user: { role?: string | null }, images: string[], stored: string[]): boolean {
  if (user.role === UserRole.admin) return false;
  const storeHost = sahafitBlobHost();
  return images.some((image) => image !== "" && !stored.includes(image) && !isSahaFitImage(image, storeHost));
}
