"use server";

import { revalidatePath } from "next/cache";
import { ExerciseAttributeValueEnum } from "@prisma/client";

import { uniqueSessionSlugs } from "../lib/session-slugs";
import { assertCanEditProgramByWeekId, inEveryLanguage, rejectsOwnerText } from "../lib/program-permissions";

import { prisma } from "@/shared/lib/prisma";
import { OBJECTIONABLE_TEXT_REJECTION } from "@/features/coach/model/objectionable-text-messages";

interface AddSessionData {
  weekId: string;
  sessionNumber: number;
  title: string;
  titleEn: string;
  titleEs: string;
  titlePt: string;
  titleRu: string;
  titleZhCn: string;
  slug: string;
  slugEn: string;
  slugEs: string;
  slugPt: string;
  slugRu: string;
  slugZhCn: string;
  description: string;
  descriptionEn: string;
  descriptionEs: string;
  descriptionPt: string;
  descriptionRu: string;
  descriptionZhCn: string;
  equipment: ExerciseAttributeValueEnum[];
  estimatedMinutes: number;
  isPremium: boolean;
}

export async function addSessionToWeek(data: AddSessionData) {
  const user = await assertCanEditProgramByWeekId(data.weekId);
  // The slugs too: they are the session's address
  if (rejectsOwnerText(user, inEveryLanguage(data, "title", "description", "slug"))) return OBJECTIONABLE_TEXT_REJECTION;

  // Check if session number already exists in this week
  const existingSession = await prisma.programSession.findUnique({
    where: {
      weekId_sessionNumber: {
        weekId: data.weekId,
        sessionNumber: data.sessionNumber,
      },
    },
  });

  if (existingSession) {
    throw new Error(`La séance ${data.sessionNumber} existe déjà dans cette semaine`);
  }

  // Unique in the whole program: two weeks with the same session title would otherwise share one page
  const week = await prisma.programWeek.findUniqueOrThrow({ where: { id: data.weekId }, select: { programId: true } });
  const slugs = await uniqueSessionSlugs(week.programId, data);

  const programSession = await prisma.programSession.create({
    data: {
      weekId: data.weekId,
      sessionNumber: data.sessionNumber,
      title: data.title,
      titleEn: data.titleEn,
      titleEs: data.titleEs,
      titlePt: data.titlePt,
      titleRu: data.titleRu,
      titleZhCn: data.titleZhCn,
      ...slugs,
      description: data.description,
      descriptionEn: data.descriptionEn,
      descriptionEs: data.descriptionEs,
      descriptionPt: data.descriptionPt,
      descriptionRu: data.descriptionRu,
      descriptionZhCn: data.descriptionZhCn,
      equipment: data.equipment,
      estimatedMinutes: data.estimatedMinutes,
      isPremium: data.isPremium,
    },
  });

  revalidatePath("/admin/programs");

  return programSession;
}
