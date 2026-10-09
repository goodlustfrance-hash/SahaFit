"use server";

import { revalidatePath } from "next/cache";
import { ExerciseAttributeValueEnum } from "@prisma/client";

import { uniqueSessionSlugs } from "../lib/session-slugs";
import { assertCanEditProgramBySessionId, inEveryLanguage, rejectsOwnerText } from "../lib/program-permissions";

import { prisma } from "@/shared/lib/prisma";
import { OBJECTIONABLE_TEXT_REJECTION } from "@/features/coach/model/objectionable-text-messages";

interface UpdateSessionData {
  sessionId: string;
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

export async function updateSession(data: UpdateSessionData) {
  const user = await assertCanEditProgramBySessionId(data.sessionId);
  // The slugs too: they are the session's address
  if (rejectsOwnerText(user, inEveryLanguage(data, "title", "description", "slug"))) return OBJECTIONABLE_TEXT_REJECTION;

  // Slugs unique in the whole program (not only in the week): the session page is found by program and session slug
  const currentSession = await prisma.programSession.findUnique({
    where: { id: data.sessionId },
    select: { week: { select: { programId: true } } },
  });

  if (!currentSession) {
    throw new Error("SESSION_NOT_FOUND");
  }

  const uniqueSlugs = await uniqueSessionSlugs(currentSession.week.programId, data, data.sessionId);

  const updatedSession = await prisma.programSession.update({
    where: { id: data.sessionId },
    data: {
      title: data.title,
      titleEn: data.titleEn,
      titleEs: data.titleEs,
      titlePt: data.titlePt,
      titleRu: data.titleRu,
      titleZhCn: data.titleZhCn,
      slug: uniqueSlugs.slug,
      slugEn: uniqueSlugs.slugEn,
      slugEs: uniqueSlugs.slugEs,
      slugPt: uniqueSlugs.slugPt,
      slugRu: uniqueSlugs.slugRu,
      slugZhCn: uniqueSlugs.slugZhCn,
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

  return updatedSession;
}
