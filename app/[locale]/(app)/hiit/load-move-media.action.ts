"use server";

import type { HiitMediaMap } from "@/features/hiit/ui/move-media";

import { prisma } from "@/shared/lib/prisma";
import { buildHiitMedia, hiitMoveSlugs } from "@/features/hiit/ui/move-media";

/**
 * Exercise rows of the catalog moves (ids for the saved sessions, thumbnails, database names), or null when the database
 * could not be read. Read-only, no input, public data (the same the page renders). Called by the page render, and again
 * from the browser when that render could not read the library (HiitMediaProvider), so a session started afterwards still
 * gets its exercise ids.
 */
export async function loadHiitMoveMedia(): Promise<HiitMediaMap | null> {
  try {
    const rows = await prisma.exercise.findMany({
      where: { slugEn: { in: hiitMoveSlugs() } },
      select: { id: true, name: true, nameEn: true, slugEn: true, fullVideoUrl: true, fullVideoImageUrl: true },
    });
    return buildHiitMedia(rows);
  } catch (error) {
    console.error("HIIT: exercise media unavailable:", error instanceof Error ? error.name : "unknown");
    return null;
  }
}
