import type { AiSignalKind, AiSignalStatus, Prisma } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";

/** The coaches of a member: owners of the programs the member follows (their own programs aside). */
export async function coachesOf(userId: string) {
  const enrollments = await prisma.userProgramEnrollment.findMany({
    where: { userId, program: { ownerId: { not: null } } },
    select: { program: { select: { owner: { select: { id: true, email: true, firstName: true, lastName: true, name: true, locale: true } } } } },
  });
  const coaches = new Map<string, { id: string; email: string; name: string; locale: string | null }>();
  for (const { program } of enrollments) {
    const owner = program.owner;
    if (!owner || owner.id === userId) continue;
    coaches.set(owner.id, { id: owner.id, email: owner.email, name: `${owner.firstName} ${owner.lastName}`.trim() || owner.name, locale: owner.locale });
  }
  return [...coaches.values()];
}

/** Signals a coach may see: shared with coaches, about members following one of the coach's programs. */
export function coachSignalsWhere(coachId: string): Prisma.AiSignalWhereInput {
  return {
    audience: "coach_and_admin",
    userId: { not: coachId },
    user: { programEnrollments: { some: { program: { ownerId: coachId } } } },
  };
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
