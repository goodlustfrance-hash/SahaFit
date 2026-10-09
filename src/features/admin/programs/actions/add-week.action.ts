"use server";

import { revalidatePath } from "next/cache";

import { assertCanEditProgram, inEveryLanguage, rejectsOwnerText } from "../lib/program-permissions";

import { prisma } from "@/shared/lib/prisma";
import { OBJECTIONABLE_TEXT_REJECTION } from "@/features/coach/model/objectionable-text-messages";

interface AddWeekData {
  programId: string;
  weekNumber: number;
  title: string;
  titleEn: string;
  titleEs: string;
  titlePt: string;
  titleRu: string;
  titleZhCn: string;
  description?: string;
  descriptionEn?: string;
  descriptionEs?: string;
  descriptionPt?: string;
  descriptionRu?: string;
  descriptionZhCn?: string;
}

export async function addWeekToProgram(data: AddWeekData) {
  const user = await assertCanEditProgram(data.programId);
  if (rejectsOwnerText(user, inEveryLanguage(data, "title", "description"))) return OBJECTIONABLE_TEXT_REJECTION;

  // Check if week number already exists
  const existingWeek = await prisma.programWeek.findUnique({
    where: {
      programId_weekNumber: {
        programId: data.programId,
        weekNumber: data.weekNumber,
      },
    },
  });

  if (existingWeek) {
    throw new Error(`La semaine ${data.weekNumber} existe déjà`);
  }

  const week = await prisma.programWeek.create({
    data: {
      programId: data.programId,
      weekNumber: data.weekNumber,
      title: data.title,
      titleEn: data.titleEn,
      titleEs: data.titleEs,
      titlePt: data.titlePt,
      titleRu: data.titleRu,
      titleZhCn: data.titleZhCn,
      description: data.description || "",
      descriptionEn: data.descriptionEn || "",
      descriptionEs: data.descriptionEs || "",
      descriptionPt: data.descriptionPt || "",
      descriptionRu: data.descriptionRu || "",
      descriptionZhCn: data.descriptionZhCn || "",
    },
  });

  revalidatePath("/admin/programs");

  return week;
}
