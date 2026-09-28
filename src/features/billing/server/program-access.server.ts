import { canAddStudent } from "../model/access";
import { getAccess, hasPremium } from "./access.server";

import type { ProgramLevel } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { countStudents, isStudentOf } from "@/features/coach/model/coach-seats";

/**
 * Who may follow a program:
 * - the SahaFit catalogue (no owner): the beginner programs are free, the others are Premium;
 * - a coach's program: free for their students (the coach pays), but a new student needs a free seat in the coach's
 *   plan (5, 30 or unlimited students);
 * - a program of a member who is not a coach (shared by link), or one's own: free.
 */
export type ProgramGate = "ok" | "premium" | "coach_full";

interface GatedProgram {
  ownerId: string | null;
  level: ProgramLevel;
}

export const isPremiumProgram = (program: GatedProgram) => program.ownerId === null && program.level !== "BEGINNER";

/** Following the sessions of a program the member is (or would be) enrolled in. */
export async function programSessionGate(userId: string | null | undefined, program: GatedProgram): Promise<ProgramGate> {
  if (!isPremiumProgram(program)) return "ok";
  return (await hasPremium(userId)) ? "ok" : "premium";
}

/** Joining a program (a new enrollment). */
export async function programEnrollGate(userId: string, program: GatedProgram): Promise<ProgramGate> {
  if (program.ownerId === null) return programSessionGate(userId, program);
  if (program.ownerId === userId) return "ok";
  const owner = await prisma.user.findUnique({ where: { id: program.ownerId }, select: { onboardingPreferences: true } });
  if (parseFitnessProfile(owner?.onboardingPreferences).accountType !== "coach") return "ok";
  if (await isStudentOf(program.ownerId, { userId })) return "ok";
  const access = await getAccess(program.ownerId);
  return canAddStudent(access, await countStudents(program.ownerId)) ? "ok" : "coach_full";
}
