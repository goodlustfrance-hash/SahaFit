"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { UserRole } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";

const YOUTUBE_ID = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;

/** Accepts a YouTube link in any form, or a direct .mp4/.webm link, and returns what the player expects */
function normalizeVideoUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const youtube = value.match(YOUTUBE_ID);
  if (youtube) return `https://www.youtube.com/embed/${youtube[1]}`;
  if (/^https?:\/\/.+\.(mp4|webm|mov)(\?.*)?$/i.test(value)) return value;
  throw new ActionError("INVALID_VIDEO_URL");
}

const mediaSchema = z.object({
  exerciseId: z.string(),
  videoUrl: z.string().max(500),
  imageUrl: z.string().max(500),
});

export const updateExerciseMediaAction = authenticatedActionClient.schema(mediaSchema).action(async ({ parsedInput, ctx }) => {
  if (ctx.user.role !== UserRole.admin) throw new ActionError("FORBIDDEN");

  const imageUrl = parsedInput.imageUrl.trim();
  if (imageUrl && !/^https?:\/\/.+\.(gif|png|jpe?g|webp|avif)(\?.*)?$/i.test(imageUrl)) throw new ActionError("INVALID_IMAGE_URL");

  const exercise = await prisma.exercise.update({
    where: { id: parsedInput.exerciseId },
    data: { fullVideoUrl: normalizeVideoUrl(parsedInput.videoUrl), fullVideoImageUrl: imageUrl || null },
    select: { id: true, fullVideoUrl: true, fullVideoImageUrl: true },
  });

  revalidatePath("/[locale]/admin/exercises", "page");
  return exercise;
});

export async function searchExercisesForAdmin(query: string) {
  return prisma.exercise.findMany({
    where: query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { nameEn: { contains: query, mode: "insensitive" } },
            { slugEn: { contains: query, mode: "insensitive" } },
          ],
        }
      : { slugEn: { startsWith: "sf-" } },
    select: { id: true, name: true, nameEn: true, slugEn: true, fullVideoUrl: true, fullVideoImageUrl: true },
    orderBy: { name: "asc" },
    take: 60,
  });
}
