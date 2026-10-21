"use server";

import { ExerciseAttributeValueEnum, ProgramLevel, ProgramVisibility } from "@prisma/client";

import { programCover } from "../lib/program-cover";
import { notBannedOwnerWhere } from "../lib/banned-owner";

import { prisma } from "@/shared/lib/prisma";
import { exerciseBlockOf } from "@/features/program-generator/model/exercise-blocks";
import { isPremiumProgram } from "@/features/billing/model/program-premium";

export interface ProgramDetail {
  id: string;
  ownerId: string | null;
  slug: string;
  slugEn: string;
  slugEs: string;
  slugPt: string;
  slugRu: string;
  slugZhCn: string;
  title: string;
  titleEn: string;
  titleEs: string;
  titlePt: string;
  titleRu: string;
  titleZhCn: string;
  description: string;
  descriptionEn: string;
  descriptionEs: string;
  descriptionPt: string;
  descriptionRu: string;
  descriptionZhCn: string;
  category: string;
  image: string;
  level: ProgramLevel;
  type: ExerciseAttributeValueEnum;
  durationWeeks: number;
  sessionsPerWeek: number;
  sessionDurationMin: number;
  equipment: ExerciseAttributeValueEnum[];
  isPremium: boolean;
  emoji?: string;
  participantCount: number;
  totalEnrollments: number;
  coaches: Array<{
    id: string;
    name: string;
    image: string;
    order: number;
  }>;
  weeks: Array<{
    id: string;
    weekNumber: number;
    title: string;
    description: string;
    sessions: Array<{
      id: string;
      sessionNumber: number;
      title: string;
      titleEn: string;
      titleEs: string;
      titlePt: string;
      titleRu: string;
      titleZhCn: string;
      description: string;
      descriptionEn: string;
      descriptionEs: string;
      descriptionPt: string;
      descriptionRu: string;
      descriptionZhCn: string;
      slug: string;
      slugEn: string;
      slugEs: string;
      slugPt: string;
      slugRu: string;
      slugZhCn: string;
      equipment: ExerciseAttributeValueEnum[];
      estimatedMinutes: number;
      isPremium: boolean;
      totalExercises: number;
      /** First exercises of the work of the day (warm-up and cool-down left out), to tell the sessions apart */
      highlights: Array<{ name: string; nameEn: string | null }>;
      /** Exercises of the work of the day beyond the highlights */
      moreExercises: number;
    }>;
  }>;
}

const HIGHLIGHTS = 4;

function sessionHighlights(exercises: Array<{ instructions: string; exercise: { name: string; nameEn: string | null } }>) {
  const blocks = exercises.map((item) => exerciseBlockOf(item.instructions));
  // Sessions generated before the warm-up was marked would all show the same warm-up here: nothing is shown for them
  if (!blocks.includes("warmup") && !blocks.includes("cooldown")) return { highlights: [], moreExercises: 0 };
  const work = exercises.filter((_, index) => blocks[index] === "main");
  return {
    highlights: work.slice(0, HIGHLIGHTS).map(({ exercise }) => ({ name: exercise.name, nameEn: exercise.nameEn })),
    moreExercises: Math.max(0, work.length - HIGHLIGHTS),
  };
}

export async function getProgramBySlug(slug: string): Promise<ProgramDetail | null> {
  try {
    const program = await prisma.program.findFirst({
      where: {
        OR: [{ slug }, { slugEn: slug }, { slugEs: slug }, { slugPt: slug }, { slugRu: slug }, { slugZhCn: slug }],
        visibility: ProgramVisibility.PUBLISHED,
        isActive: true,
        AND: [notBannedOwnerWhere(new Date())],
      },
      include: {
        coaches: {
          orderBy: { order: "asc" },
        },
        weeks: {
          include: {
            sessions: {
              include: {
                exercises: {
                  include: {
                    suggestedSets: true,
                    exercise: { select: { name: true, nameEn: true } },
                  },
                  orderBy: { order: "asc" },
                },
              },
              orderBy: { sessionNumber: "asc" },
            },
          },
          orderBy: { weekNumber: "asc" },
        },
        enrollments: {
          select: {
            id: true,
          },
        },
      },
    });

    if (!program) {
      return null;
    }

    return {
      id: program.id,
      ownerId: program.ownerId,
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
      // The rule the gates apply, not the stored flag
      isPremium: isPremiumProgram(program),
      participantCount: program.participantCount,
      totalEnrollments: program.enrollments.length,
      coaches: program.coaches.map((coach) => ({
        id: coach.id,
        name: coach.name,
        image: coach.image,
        order: coach.order,
      })),
      weeks: program.weeks.map((week) => ({
        id: week.id,
        weekNumber: week.weekNumber,
        title: week.title,
        titleEn: week.titleEn,
        titleEs: week.titleEs,
        titlePt: week.titlePt,
        titleRu: week.titleRu,
        titleZhCn: week.titleZhCn,
        description: week.description,
        descriptionEn: week.descriptionEn,
        descriptionEs: week.descriptionEs,
        descriptionPt: week.descriptionPt,
        descriptionRu: week.descriptionRu,
        descriptionZhCn: week.descriptionZhCn,
        sessions: week.sessions.map((session) => ({
          id: session.id,
          sessionNumber: session.sessionNumber,
          title: session.title,
          titleEn: session.titleEn,
          titleEs: session.titleEs,
          titlePt: session.titlePt,
          titleRu: session.titleRu,
          titleZhCn: session.titleZhCn,
          description: session.description,
          descriptionEn: session.descriptionEn,
          descriptionEs: session.descriptionEs,
          descriptionPt: session.descriptionPt,
          descriptionRu: session.descriptionRu,
          descriptionZhCn: session.descriptionZhCn,
          slug: session.slug,
          slugEn: session.slugEn,
          slugEs: session.slugEs,
          slugPt: session.slugPt,
          slugRu: session.slugRu,
          slugZhCn: session.slugZhCn,
          equipment: session.equipment,
          estimatedMinutes: session.estimatedMinutes,
          isPremium: session.isPremium,
          totalExercises: session.exercises.length,
          ...sessionHighlights(session.exercises),
        })),
      })),
    };
  } catch (error) {
    console.error("Error fetching program by slug:", error);
    return null;
  }
}
