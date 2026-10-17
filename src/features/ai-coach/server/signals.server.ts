import { cache } from "react";

import type { AiSignalKind, AiSignalStatus, Prisma } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";
import { notBannedOwnerWhere } from "@/features/programs/lib/banned-owner";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { getAccess } from "@/features/billing/server/access.server";

/**
 * A member's coach, for the AI coach's alerts, is a coach account with a coach plan in force: anyone may pick "coach" at
 * sign-up or publish a program for free, and neither alone may receive a member's health alerts. Admins see every alert
 * on their own pages.
 */
const isCoachAccount = (onboardingPreferences: unknown) => parseFitnessProfile(onboardingPreferences).accountType === "coach";
const hasCoachPlan = async (userId: string) => (await getAccess(userId)).coachPlan !== null;

/** Whether this user is such a coach (the plan is read only for a coach account). The AI coach names no one else as coach. */
export async function isLiveCoach(user: { id: string; onboardingPreferences: unknown }): Promise<boolean> {
  return isCoachAccount(user.onboardingPreferences) && (await hasCoachPlan(user.id));
}

const ownerSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  name: true,
  locale: true,
  onboardingPreferences: true,
} as const;

/**
 * The coaches of a member: owners of the programs the member follows (their own programs aside) who are such coaches. A
 * banned coach is none (App Store rule 1.2): their programs are hidden, and their alerts stop with them.
 */
export async function coachesOf(userId: string, now = new Date()) {
  const enrollments = await prisma.userProgramEnrollment.findMany({
    where: { userId, program: { ownerId: { not: null }, AND: [notBannedOwnerWhere(now)] } },
    select: { program: { select: { owner: { select: ownerSelect } } } },
  });
  const coaches: Array<{ id: string; email: string; name: string; locale: string | null }> = [];
  const seen = new Set([userId]);
  for (const { program } of enrollments) {
    const owner = program.owner;
    if (!owner || seen.has(owner.id)) continue;
    seen.add(owner.id);
    if (!(await isLiveCoach(owner))) continue;
    const name = `${owner.firstName} ${owner.lastName}`.trim() || owner.name;
    coaches.push({ id: owner.id, email: owner.email, name, locale: owner.locale });
  }
  return coaches;
}

/** Signals a coach may see: shared with coaches, about members following one of the coach's programs. Read through coachSignalsAccess. */
function coachSignalsWhere(coachId: string): Prisma.AiSignalWhereInput {
  return {
    audience: "coach_and_admin",
    userId: { not: coachId },
    user: { programEnrollments: { some: { program: { ownerId: coachId } } } },
  };
}

/**
 * What a member may see of their students' alerts: "open" for a coach account with a coach plan in force (`where` selects
 * the alerts), "locked" for a coach account without one (the coach plans are offered instead), "none" for everyone else.
 * Every coach page, route and action reads the alerts through it. Cached for the request, like getAccess.
 */
export type CoachSignalsAccess =
  | { status: "open"; where: Prisma.AiSignalWhereInput }
  | { status: "locked"; where: null }
  | { status: "none"; where: null };

export const coachSignalsAccess = cache(async (userId: string): Promise<CoachSignalsAccess> => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { onboardingPreferences: true } });
  if (!isCoachAccount(user?.onboardingPreferences)) return { status: "none", where: null };
  if (!(await hasCoachPlan(userId))) return { status: "locked", where: null };
  return { status: "open", where: coachSignalsWhere(userId) };
});

/** Marking an alert seen, resolved or open again: an admin any alert, a coach with a coach plan in force the alerts they see. */
export async function canHandleSignal(viewer: { id: string; role?: string | null }, signalId: string): Promise<boolean> {
  if (viewer.role === "admin") return true;
  const { where } = await coachSignalsAccess(viewer.id);
  if (!where) return false;
  return (await prisma.aiSignal.count({ where: { AND: [{ id: signalId }, where] } })) === 1;
}

export const SIGNAL_KIND_LABELS_FR: Record<AiSignalKind, string> = {
  injury: "Blessure",
  pain: "Douleur",
  demotivation: "Démotivation",
  diet_slip: "Écart alimentaire",
  session_feedback: "Retour de séance",
  frustration: "Frustration",
  distress: "Détresse",
  bug: "Bug de l'app",
};

export const SIGNAL_STATUSES: readonly AiSignalStatus[] = ["open", "acknowledged", "resolved"];

const memberSelect = { id: true, email: true, firstName: true, lastName: true, name: true, image: true } as const;

export const signalListSelect = {
  id: true,
  kind: true,
  severity: true,
  audience: true,
  summary: true,
  excerpt: true,
  occurrences: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  handledAt: true,
  user: { select: memberSelect },
  handledBy: { select: { firstName: true, lastName: true, name: true } },
} as const;

export type SignalListItem = Prisma.AiSignalGetPayload<{ select: typeof signalListSelect }>;
