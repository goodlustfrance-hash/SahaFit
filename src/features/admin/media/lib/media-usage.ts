import { prisma } from "@/shared/lib/prisma";

/**
 * Names of the exercises using each stored file as video or photo, so the library can say where a file is used and
 * warn before deleting it. Server only.
 */
export async function exercisesUsingMedia(urls: string[]): Promise<Record<string, string[]>> {
  if (urls.length === 0) return {};
  const exercises = await prisma.exercise.findMany({
    where: { OR: [{ fullVideoUrl: { in: urls } }, { fullVideoImageUrl: { in: urls } }] },
    select: { name: true, fullVideoUrl: true, fullVideoImageUrl: true },
    orderBy: { name: "asc" },
  });
  const wanted = new Set(urls);
  const usage: Record<string, string[]> = {};
  for (const exercise of exercises) {
    for (const url of new Set([exercise.fullVideoUrl, exercise.fullVideoImageUrl])) {
      if (url && wanted.has(url)) (usage[url] ??= []).push(exercise.name);
    }
  }
  return usage;
}
