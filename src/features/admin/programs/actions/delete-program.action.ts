"use server";

import { revalidatePath } from "next/cache";

import { assertCanEditProgram } from "../lib/program-permissions";

import { prisma } from "@/shared/lib/prisma";

export async function deleteProgram(programId: string) {
  await assertCanEditProgram(programId);

  const program = await prisma.program.findUnique({
    where: { id: programId },
    select: { id: true },
  });

  if (!program) {
    throw new Error("Program not found");
  }

  // UserProgramEnrollment does not cascade from Program, so enrollments must be cleared first
  // (an owned program always has at least the owner's own enrollment).
  await prisma.$transaction([
    prisma.userProgramEnrollment.deleteMany({ where: { programId } }),
    prisma.program.delete({ where: { id: programId } }),
  ]);

  revalidatePath("/admin/programs");

  return { success: true };
}