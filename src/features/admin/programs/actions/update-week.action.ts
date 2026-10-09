"use server";

import { revalidatePath } from "next/cache";

import { assertCanEditProgramByWeekId, inEveryLanguage, rejectsOwnerText } from "../lib/program-permissions";

import { prisma } from "@/shared/lib/prisma";
import { OBJECTIONABLE_TEXT_REJECTION } from "@/features/coach/model/objectionable-text-messages";

interface UpdateWeekData {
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

export async function updateWeek(weekId: string, data: UpdateWeekData) {
  const user = await assertCanEditProgramByWeekId(weekId);
  if (rejectsOwnerText(user, inEveryLanguage(data, "title", "description"))) return OBJECTIONABLE_TEXT_REJECTION;

  try {
    const updatedWeek = await prisma.programWeek.update({
      where: {
        id: weekId,
      },
      data: {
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

    // Revalider les caches
    revalidatePath("/admin/programs");

    return updatedWeek;
  } catch (error) {
    console.error("Error updating week:", error);
    throw new Error("Erreur lors de la mise à jour de la semaine");
  }
}
