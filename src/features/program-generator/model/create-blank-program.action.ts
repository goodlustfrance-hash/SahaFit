"use server";

import { randomBytes } from "crypto";

import { z } from "zod";
import slugify from "slugify";
import { ExerciseAttributeValueEnum, Prisma, ProgramLevel, ProgramVisibility, UserRole } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";
import { OBJECTIONABLE_TEXT } from "@/features/coach/model/objectionable-text-messages";
import { findObjectionableText } from "@/features/coach/model/objectionable-text";

/** A user keeps at most this many owned programs, so that nobody fills the database by accident */
const MAX_OWNED_PROGRAMS = 20;

const slug = (text: string) => slugify(text, { lower: true, strict: true, locale: "fr" });

const WEEK_TITLE = (n: number) => ({
  title: `Semaine ${n}`,
  titleEn: `Week ${n}`,
  titleEs: `Semana ${n}`,
  titlePt: `Semana ${n}`,
  titleRu: `Неделя ${n}`,
  titleZhCn: `第 ${n} 周`,
});

const SESSION_TITLE = (n: number) => ({
  title: `Séance ${n}`,
  titleEn: `Session ${n}`,
  titleEs: `Sesión ${n}`,
  titlePt: `Sessão ${n}`,
  titleRu: `Тренировка ${n}`,
  titleZhCn: `训练 ${n}`,
});

const createBlankProgramSchema = z.object({
  title: z.string().trim().min(1).max(60),
  weeks: z.number().int().min(1).max(12),
  sessionsPerWeek: z.number().int().min(1).max(7),
});

export const createBlankProgramAction = authenticatedActionClient.schema(createBlankProgramSchema).action(async ({ parsedInput, ctx }) => {
  const owned = await prisma.program.count({ where: { ownerId: ctx.user.id } });
  if (owned >= MAX_OWNED_PROGRAMS) throw new ActionError("TOO_MANY_PROGRAMS");
  // The title is shown to the members who follow the program (an administrator's is not checked)
  if (ctx.user.role !== UserRole.admin && findObjectionableText(parsedInput.title)) throw new ActionError(OBJECTIONABLE_TEXT);

  const programSlug = `${slug(parsedInput.title).slice(0, 60)}-${randomBytes(4).toString("hex")}`;

  const weeksData: Prisma.ProgramWeekCreateWithoutProgramInput[] = Array.from({ length: parsedInput.weeks }, (_, weekIndex) => {
    const weekNumber = weekIndex + 1;
    const weekTitles = WEEK_TITLE(weekNumber);

    const sessionsData: Prisma.ProgramSessionCreateWithoutWeekInput[] = Array.from(
      { length: parsedInput.sessionsPerWeek },
      (_, sessionIndex) => {
        const sessionNumber = sessionIndex + 1;
        const sessionTitles = SESSION_TITLE(sessionNumber);
        // Includes the week number, so it stays unique across the whole program (sessions are looked up by program + session slug)
        const sessionSlug = `semaine-${weekNumber}-seance-${sessionNumber}`;

        return {
          sessionNumber,
          title: sessionTitles.title,
          titleEn: sessionTitles.titleEn,
          titleEs: sessionTitles.titleEs,
          titlePt: sessionTitles.titlePt,
          titleRu: sessionTitles.titleRu,
          titleZhCn: sessionTitles.titleZhCn,
          slug: sessionSlug,
          slugEn: sessionSlug,
          slugEs: sessionSlug,
          slugPt: sessionSlug,
          slugRu: sessionSlug,
          slugZhCn: sessionSlug,
          description: "",
          descriptionEn: "",
          descriptionEs: "",
          descriptionPt: "",
          descriptionRu: "",
          descriptionZhCn: "",
          estimatedMinutes: 45,
          isPremium: false,
        };
      },
    );

    return {
      weekNumber,
      title: weekTitles.title,
      titleEn: weekTitles.titleEn,
      titleEs: weekTitles.titleEs,
      titlePt: weekTitles.titlePt,
      titleRu: weekTitles.titleRu,
      titleZhCn: weekTitles.titleZhCn,
      description: "",
      descriptionEn: "",
      descriptionEs: "",
      descriptionPt: "",
      descriptionRu: "",
      descriptionZhCn: "",
      sessions: { create: sessionsData },
    };
  });

  const program = await prisma.program.create({
    data: {
      ownerId: ctx.user.id,
      slug: programSlug,
      slugEn: programSlug,
      slugEs: programSlug,
      slugPt: programSlug,
      slugRu: programSlug,
      slugZhCn: programSlug,
      title: parsedInput.title,
      titleEn: parsedInput.title,
      titleEs: parsedInput.title,
      titlePt: parsedInput.title,
      titleRu: parsedInput.title,
      titleZhCn: parsedInput.title,
      description: parsedInput.title,
      descriptionEn: parsedInput.title,
      descriptionEs: parsedInput.title,
      descriptionPt: parsedInput.title,
      descriptionRu: parsedInput.title,
      descriptionZhCn: parsedInput.title,
      category: "custom",
      image: "/images/emojis/SahaFitBiceps.png",
      level: ProgramLevel.BEGINNER,
      type: ExerciseAttributeValueEnum.STRENGTH,
      durationWeeks: parsedInput.weeks,
      sessionsPerWeek: parsedInput.sessionsPerWeek,
      sessionDurationMin: 45,
      isPremium: false,
      isActive: true,
      visibility: ProgramVisibility.PUBLISHED,
      weeks: { create: weeksData },
    },
    select: { id: true, slug: true },
  });

  // The author follows their own blank program straight away
  await prisma.userProgramEnrollment.create({ data: { userId: ctx.user.id, programId: program.id } });

  return { slug: program.slug };
});
