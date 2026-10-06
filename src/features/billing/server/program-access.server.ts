import { isPremiumProgram } from "../model/program-premium";
import { canAddStudent } from "../model/access";
import { getAccess, hasPremium } from "./access.server";

import type { ProgramLevel } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { countStudents, isStudentOf } from "@/features/coach/model/coach-seats";
import { hasBlocked } from "@/features/coach/model/coach-blocks";

/**
 * Who may follow a program:
 * - the SahaFit catalogue (no owner): the beginner programs are free, the others are Premium;
 * - a coach's program: free for their students (the coach pays), but a new student needs a free seat in the coach's
 *   plan (5, 30 or unlimited students). Joining it makes that coach the member's coach (name, e-mail and AI coach
 *   alerts visible to them): never for a member who blocked the coach, and only with the member's yes (the
 *   invitation card, or the same consent text when joining by link), unless they already follow one of the coach's
 *   programs;
 * - a program of a member who is not a coach (shared by link), or one's own: free.
 */
export type ProgramGate = "ok" | "premium" | "coach_full" | "blocked" | "needs_consent";

interface GatedProgram {
  ownerId: string | null;
  level: ProgramLevel;
}

export { isPremiumProgram };

/** Following the sessions of a program the member is (or would be) enrolled in. */
export async function programSessionGate(userId: string | null | undefined, program: GatedProgram): Promise<ProgramGate> {
  if (!isPremiumProgram(program)) return "ok";
  return (await hasPremium(userId)) ? "ok" : "premium";
}

/** Joining a program (a new enrollment). `coachConsent`: the member accepted the coach after reading the consent text. */
export async function programEnrollGate(
  userId: string,
  program: GatedProgram,
  { coachConsent = false, email = null }: { coachConsent?: boolean; email?: string | null } = {},
): Promise<ProgramGate> {
  if (program.ownerId === null) return programSessionGate(userId, program);
  if (program.ownerId === userId) return "ok";
  const owner = await prisma.user.findUnique({ where: { id: program.ownerId }, select: { onboardingPreferences: true } });
  if (parseFitnessProfile(owner?.onboardingPreferences).accountType !== "coach") return "ok";
  if (await hasBlocked(prisma, userId, program.ownerId)) return "blocked";
  // Already this coach's student (enrolled in another of their programs): the yes was given then
  if (await isStudentOf(program.ownerId, { userId })) return "ok";
  if (!coachConsent) return "needs_consent";
  // Their own invitation (not answered yet) already holds a seat of this coach: the yes is given, no new seat needed
  if (email && (await isStudentOf(program.ownerId, { email }))) return "ok";
  const access = await getAccess(program.ownerId);
  return canAddStudent(access, await countStudents(program.ownerId)) ? "ok" : "coach_full";
}
