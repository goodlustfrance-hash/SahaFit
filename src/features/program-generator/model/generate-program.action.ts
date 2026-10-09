"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { UserRole } from "@prisma/client";

import { saveGeneratedProgram } from "./save-program";
import { generatorInputSchema } from "./build-program-plan";

import { prisma } from "@/shared/lib/prisma";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { OBJECTIONABLE_NAME, OBJECTIONABLE_TEXT } from "@/features/coach/model/objectionable-text-messages";
import { findObjectionableText } from "@/features/coach/model/objectionable-text";
import { hasPremium } from "@/features/billing/server/access.server";

/** A user keeps at most this many generated programs, so that nobody fills the database by accident */
const MAX_OWNED_PROGRAMS = 20;

export const generateProgramAction = authenticatedActionClient.schema(generatorInputSchema).action(async ({ parsedInput, ctx }) => {
  const owned = await prisma.program.count({ where: { ownerId: ctx.user.id } });
  if (owned >= MAX_OWNED_PROGRAMS) throw new ActionError("TOO_MANY_PROGRAMS");
  // Free accounts get the beginner level, like the catalogue: a generated program would otherwise open every level
  if (parsedInput.level !== "beginner" && !(await hasPremium(ctx.user.id))) throw new ActionError("PREMIUM_REQUIRED");

  const user = await prisma.user.findUnique({
    where: { id: ctx.user.id },
    select: { firstName: true, lastName: true, name: true, onboardingPreferences: true, coachLogo: true },
  });
  const isCoach = parseFitnessProfile(user?.onboardingPreferences).accountType === "coach";
  const coachName = isCoach ? [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.name || null : null;
  // The title and the coach's name are shown to the members who follow the program (an administrator's are not checked)
  if (ctx.user.role !== UserRole.admin) {
    if (findObjectionableText(parsedInput.title)) throw new ActionError(OBJECTIONABLE_TEXT);
    if (findObjectionableText(coachName)) throw new ActionError(OBJECTIONABLE_NAME);
  }

  const saved = await saveGeneratedProgram(prisma, parsedInput, {
    ownerId: ctx.user.id,
    coachName,
    coachImage: isCoach ? user?.coachLogo : null,
  });

  // The author follows the program straight away
  await prisma.userProgramEnrollment.create({ data: { userId: ctx.user.id, programId: saved.id } });

  revalidatePath("/[locale]/programs", "page");
  return saved;
});

export const deleteOwnProgramAction = authenticatedActionClient
  .schema(z.object({ programId: z.string() }))
  .action(async ({ parsedInput, ctx }) => {
    const program = await prisma.program.findFirst({ where: { id: parsedInput.programId, ownerId: ctx.user.id }, select: { id: true } });
    if (!program) throw new ActionError("NOT_FOUND");

    // Enrollments do not cascade from the program, their progress rows cascade from the enrollment
    await prisma.$transaction([
      prisma.userProgramEnrollment.deleteMany({ where: { programId: program.id } }),
      prisma.program.delete({ where: { id: program.id } }),
    ]);

    revalidatePath("/[locale]/programs", "page");
    return { deleted: true };
  });
