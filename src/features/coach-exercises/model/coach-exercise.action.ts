"use server";

import { randomUUID } from "node:crypto";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { UserRole } from "@prisma/client";

import { normalizeVideoInput } from "@/shared/lib/video-embed";
import { prisma } from "@/shared/lib/prisma";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";
import { OBJECTIONABLE_TEXT } from "@/features/coach/model/objectionable-text-messages";
import { findObjectionableText } from "@/features/coach/model/objectionable-text";
import { getAccess } from "@/features/billing/server/access.server";

/**
 * A coach's own content in their programs: exercises of their own (name, instructions, video, photo), kept out of the
 * SahaFit library, and their own video and photo on any exercise of a program they own, shown to their students
 * instead of the library's. Both come with a coach plan (an administrator always may).
 */

const IMAGE_URL = /^https:\/\/.+\.(gif|png|jpe?g|webp|avif)(\?.*)?$/i;

/** The exercise sheet shows descriptions as HTML: a coach's plain text is escaped, its line breaks kept. */
function descriptionHtml(text: string): string | null {
  if (!text) return null;
  const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  return escaped.replace(/\r?\n/g, "<br />");
}

async function assertCanCustomize(user: { id: string; role?: string | null }) {
  if (user.role === UserRole.admin) return;
  if ((await getAccess(user.id)).coachPlan === null) throw new ActionError("NOT_ALLOWED");
}

function videoOf(input: string): string | null {
  const result = normalizeVideoInput(input);
  if (!result.ok) throw new ActionError("INVALID_VIDEO_URL");
  return result.url;
}

function imageOf(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  if (!IMAGE_URL.test(value)) throw new ActionError("INVALID_IMAGE_URL");
  return value;
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000),
  video: z.string().max(4000),
  imageUrl: z.string().max(1000),
});

export const createCoachExerciseAction = authenticatedActionClient.schema(createSchema).action(async ({ parsedInput, ctx }) => {
  await assertCanCustomize(ctx.user);
  // The coach's students read the name and instructions in the programs (an administrator's are not checked)
  if (ctx.user.role !== UserRole.admin && findObjectionableText(parsedInput.name, parsedInput.description)) {
    throw new ActionError(OBJECTIONABLE_TEXT);
  }
  const fullVideoUrl = videoOf(parsedInput.video);
  const fullVideoImageUrl = imageOf(parsedInput.imageUrl);
  const exercise = await prisma.exercise.create({
    data: {
      name: parsedInput.name,
      description: descriptionHtml(parsedInput.description),
      fullVideoUrl,
      fullVideoImageUrl,
      isCustom: true,
      ownerId: ctx.user.id,
      // Never shown: a unique slug that cannot collide with the library's
      slug: `perso-${randomUUID()}`,
    },
    include: { attributes: { include: { attributeName: true, attributeValue: true } } },
  });
  return exercise;
});

const mediaSchema = z.object({
  programSessionExerciseId: z.string().min(1),
  video: z.string().max(4000),
  imageUrl: z.string().max(1000),
});

export const updateProgramExerciseMediaAction = authenticatedActionClient.schema(mediaSchema).action(async ({ parsedInput, ctx }) => {
  const row = await prisma.programSessionExercise.findUnique({
    where: { id: parsedInput.programSessionExerciseId },
    select: { id: true, session: { select: { week: { select: { program: { select: { ownerId: true, slug: true } } } } } } },
  });
  const program = row?.session.week.program;
  if (!row || !program) throw new ActionError("NOT_FOUND");
  if (ctx.user.role !== UserRole.admin && program.ownerId !== ctx.user.id) throw new ActionError("NOT_ALLOWED");
  await assertCanCustomize(ctx.user);

  const saved = await prisma.programSessionExercise.update({
    where: { id: row.id },
    data: { videoUrl: videoOf(parsedInput.video), imageUrl: imageOf(parsedInput.imageUrl) },
    select: { id: true, videoUrl: true, imageUrl: true },
  });
  revalidatePath(`/[locale]/programs/${program.slug}`, "layout");
  return saved;
});
