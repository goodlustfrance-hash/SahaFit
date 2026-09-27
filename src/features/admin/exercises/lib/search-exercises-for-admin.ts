import { ADMIN_EXERCISES_TAKE, adminExercisesWhere } from "../model/media-filter";

import type { AdminMediaFilter } from "../model/media-filter";

import { prisma } from "@/shared/lib/prisma";

/**
 * Exercises of the admin media page and how many match in all. A plain server function called by the page (not a
 * server action), so it is not reachable from the browser.
 */
export async function searchExercisesForAdmin(query: string, filter: AdminMediaFilter = "all") {
  const where = adminExercisesWhere(query, filter);
  const [exercises, total] = await Promise.all([
    prisma.exercise.findMany({
      where,
      select: { id: true, name: true, nameEn: true, slugEn: true, fullVideoUrl: true, fullVideoImageUrl: true },
      orderBy: { name: "asc" },
      take: ADMIN_EXERCISES_TAKE,
    }),
    prisma.exercise.count({ where }),
  ]);
  return { exercises, total };
}
