"use server";

import { ProgramVisibility } from "@prisma/client";

import type { PublicProgram } from "@/features/programs/actions/get-public-programs.action";

import { prisma } from "@/shared/lib/prisma";
import { programCover } from "@/features/programs/lib/program-cover";
import { notBannedOwnerWhere } from "@/features/programs/lib/banned-owner";


export interface ReceivedProgram extends PublicProgram {
  coachName: string | null;
}

/** Programs someone else (a coach) owns, that this user is enrolled in — shown as "programs from my coach". */
export async function getReceivedPrograms(userId: string): Promise<ReceivedProgram[]> {
  try {
    const enrollments = await prisma.userProgramEnrollment.findMany({
      where: {
        userId,
        program: {
          ownerId: { not: null },
          NOT: { ownerId: userId },
          AND: [notBannedOwnerWhere(new Date())],
        },
      },
      include: {
        program: {
          include: {
            weeks: {
              select: {
                sessions: { select: { _count: { select: { exercises: true } } } },
              },
            },
            enrollments: { select: { id: true } },
            coaches: { select: { name: true }, orderBy: { order: "asc" }, take: 1 },
          },
        },
      },
      orderBy: { enrolledAt: "desc" },
    });

    return enrollments
      .filter((enrollment) => enrollment.program.visibility === ProgramVisibility.PUBLISHED && enrollment.program.isActive)
      .map(({ program }) => ({
        id: program.id,

        slug: program.slug,
        slugEn: program.slugEn,
        slugEs: program.slugEs,
        slugPt: program.slugPt,
        slugRu: program.slugRu,
        slugZhCn: program.slugZhCn,

        title: program.title,
        titleEn: program.titleEn,
        titleEs: program.titleEs,
        titlePt: program.titlePt,
        titleRu: program.titleRu,
        titleZhCn: program.titleZhCn,

        description: program.description,
        descriptionEn: program.descriptionEn,
        descriptionEs: program.descriptionEs,
        descriptionPt: program.descriptionPt,
        descriptionRu: program.descriptionRu,
        descriptionZhCn: program.descriptionZhCn,

        category: program.category,
        image: programCover(program.image),
        level: program.level,
        type: program.type,
        durationWeeks: program.durationWeeks,
        sessionsPerWeek: program.sessionsPerWeek,
        sessionDurationMin: program.sessionDurationMin,
        equipment: program.equipment,
        isPremium: program.isPremium,
        participantCount: program.participantCount,
        totalWeeks: program.weeks.length,
        totalSessions: program.weeks.reduce((acc, week) => acc + week.sessions.length, 0),
        totalExercises: program.weeks.reduce(
          (acc, week) => acc + week.sessions.reduce((sessAcc, session) => sessAcc + session._count.exercises, 0),
          0,
        ),
        totalEnrollments: program.enrollments.length,

        coachName: program.coaches[0]?.name ?? null,
      }));
  } catch (error) {
    console.error("Error fetching received programs:", error);
    return [];
  }
}
