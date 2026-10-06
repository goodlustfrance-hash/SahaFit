"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { UserRole } from "@prisma/client";

import { normalizeVideoInput } from "@/shared/lib/video-embed";
import { prisma } from "@/shared/lib/prisma";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";

/** A YouTube link, a video file, or a link or iframe code of a known video host (Adilo, Vimeo…): what the player expects */
function normalizeVideoUrl(raw: string): string | null {
  const result = normalizeVideoInput(raw);
  if (!result.ok) throw new ActionError("INVALID_VIDEO_URL");
  return result.url;
}

const mediaSchema = z.object({
  exerciseId: z.string(),
  // An iframe code is longer than a link: only its address is kept
  videoUrl: z.string().max(4000),
  imageUrl: z.string().max(500),
});

export const updateExerciseMediaAction = authenticatedActionClient.schema(mediaSchema).action(async ({ parsedInput, ctx }) => {
  if (ctx.user.role !== UserRole.admin) throw new ActionError("FORBIDDEN");

  const imageUrl = parsedInput.imageUrl.trim();
  // https only, like the coaches' exercises: the site and the store apps would block an http picture
  if (imageUrl && !/^https:\/\/.+\.(gif|png|jpe?g|webp|avif)(\?.*)?$/i.test(imageUrl)) throw new ActionError("INVALID_IMAGE_URL");

  const exercise = await prisma.exercise.update({
    where: { id: parsedInput.exerciseId },
    data: { fullVideoUrl: normalizeVideoUrl(parsedInput.videoUrl), fullVideoImageUrl: imageUrl || null },
    select: { id: true, fullVideoUrl: true, fullVideoImageUrl: true },
  });

  revalidatePath("/[locale]/admin/exercises", "page");
  return exercise;
});
