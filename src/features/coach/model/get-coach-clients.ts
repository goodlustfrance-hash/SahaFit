"use server";

import { prisma } from "@/shared/lib/prisma";

export interface CoachClient {
  id: string;
  name: string;
  email: string;
  programs: string[];
  lastEnrolledAt: Date;
}

/** Users enrolled in at least one program owned by this coach, most recently active first. */
export async function getCoachClients(coachId: string): Promise<CoachClient[]> {
  const enrollments = await prisma.userProgramEnrollment.findMany({
    where: {
      userId: { not: coachId },
      program: { ownerId: coachId },
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
      program: { select: { title: true } },
    },
    orderBy: { enrolledAt: "desc" },
  });

  const clientsById = new Map<string, CoachClient>();
  for (const enrollment of enrollments) {
    const existing = clientsById.get(enrollment.user.id);
    if (existing) {
      if (!existing.programs.includes(enrollment.program.title)) existing.programs.push(enrollment.program.title);
      continue;
    }
    clientsById.set(enrollment.user.id, {
      id: enrollment.user.id,
      name: enrollment.user.name,
      email: enrollment.user.email,
      programs: [enrollment.program.title],
      lastEnrolledAt: enrollment.enrolledAt,
    });
  }

  return Array.from(clientsById.values());
}
