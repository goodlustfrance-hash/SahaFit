"use server";

import { revalidatePath } from "next/cache";
import { ProgramLevel, ExerciseAttributeValueEnum } from "@prisma/client";

import { assertCanEditProgram, inEveryLanguage, rejectsOwnerImages, rejectsOwnerText } from "../lib/program-permissions";

import { generateSlug } from "@/shared/lib/slug";
import { prisma } from "@/shared/lib/prisma";
import { IMAGE_NOT_HOSTED_REJECTION } from "@/features/programs/lib/sahafit-image";
import { OBJECTIONABLE_TEXT_REJECTION } from "@/features/coach/model/objectionable-text-messages";
import { isPremiumProgram } from "@/features/billing/model/program-premium";

interface UpdateProgramData {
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
  coaches: Array<{
    id: string;
    name: string;
    image: string;
    order: number;
  }>;
}

export async function updateProgram(programId: string, data: UpdateProgramData) {
  const user = await assertCanEditProgram(programId);
  // The coaches' names are shown on the program too
  const texts = [...inEveryLanguage(data, "title", "description"), ...data.coaches.map((coach) => coach.name)];
  if (rejectsOwnerText(user, texts)) return OBJECTIONABLE_TEXT_REJECTION;

  try {
    // Addresses stay stable: links already sent (to a client, in a chat) keep working. A catalogue program keeps its
    // fixed slugs (the seed finds it by them); a member's or coach's program only gets a new slug in the languages
    // whose title changed, with the program's id suffix like the generated ones, so two programs may share a title.
    const current = await prisma.program.findUniqueOrThrow({
      where: { id: programId },
      select: {
        ownerId: true,
        slug: true,
        slugEn: true,
        slugEs: true,
        slugPt: true,
        slugRu: true,
        slugZhCn: true,
        title: true,
        titleEn: true,
        titleEs: true,
        titlePt: true,
        titleRu: true,
        titleZhCn: true,
        image: true,
        coaches: { select: { image: true } },
      },
    });
    const stored = [current.image, ...current.coaches.map((coach) => coach.image)];
    if (rejectsOwnerImages(user, [data.image, ...data.coaches.map((coach) => coach.image)], stored)) return IMAGE_NOT_HOSTED_REJECTION;

    const slugFor = (title: string, previousTitle: string, previousSlug: string) =>
      current.ownerId === null || title === previousTitle ? previousSlug : `${generateSlug(title).slice(0, 60)}-${programId.slice(0, 8)}`;
    const slug = slugFor(data.title, current.title, current.slug);
    const slugEn = slugFor(data.titleEn, current.titleEn, current.slugEn);
    const slugEs = slugFor(data.titleEs, current.titleEs, current.slugEs);
    const slugPt = slugFor(data.titlePt, current.titlePt, current.slugPt);
    const slugRu = slugFor(data.titleRu, current.titleRu, current.slugRu);
    const slugZhCn = slugFor(data.titleZhCn, current.titleZhCn, current.slugZhCn);

    // Check if any slug already exists (excluding current program)
    const existingProgram = await prisma.program.findFirst({
      where: {
        AND: [
          { id: { not: programId } },
          {
            OR: [{ slug }, { slugEn }, { slugEs }, { slugPt }, { slugRu }, { slugZhCn }],
          },
        ],
      },
    });

    if (existingProgram) {
      throw new Error("Un programme avec ce nom existe déjà dans une des langues");
    }

    const updatedProgram = await prisma.$transaction(async (tx) => {
      // Update the program
      const program = await tx.program.update({
        where: {
          id: programId,
        },
        data: {
          slug,
          slugEn,
          slugEs,
          slugPt,
          slugRu,
          slugZhCn,
          title: data.title,
          titleEn: data.titleEn,
          titleEs: data.titleEs,
          titlePt: data.titlePt,
          titleRu: data.titleRu,
          titleZhCn: data.titleZhCn,
          description: data.description,
          descriptionEn: data.descriptionEn,
          descriptionEs: data.descriptionEs,
          descriptionPt: data.descriptionPt,
          descriptionRu: data.descriptionRu,
          descriptionZhCn: data.descriptionZhCn,
          category: data.category,
          image: data.image,
          level: data.level,
          type: data.type,
          durationWeeks: data.durationWeeks,
          sessionsPerWeek: data.sessionsPerWeek,
          sessionDurationMin: data.sessionDurationMin,
          equipment: data.equipment,
          // The catalogue's rule (beginner free, the other levels Premium), whatever the form sent
          isPremium: isPremiumProgram({ ownerId: current.ownerId, level: data.level }),
        },
      });

      // Delete existing coaches
      await tx.programCoach.deleteMany({
        where: {
          programId,
        },
      });

      // Create new coaches
      if (data.coaches.length > 0) {
        const coachesToCreate = data.coaches.map((coach, index) => ({
          programId,
          name: coach.name,
          image: coach.image,
          order: index,
        }));

        await tx.programCoach.createMany({
          data: coachesToCreate,
        });
      }

      return program;
    });

    // Revalider les caches
    revalidatePath("/admin/programs");
    revalidatePath(`/admin/programs/${programId}/edit`);

    return updatedProgram;
  } catch (error) {
    console.error("Error updating program:", error);
    throw new Error("Erreur lors de la mise à jour du programme");
  }
}
