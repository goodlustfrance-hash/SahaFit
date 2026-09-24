import { Metadata } from "next";
import { getI18n } from "locales/server";

import type { HiitMediaMap } from "@/features/hiit/ui/move-media";

import { prisma } from "@/shared/lib/prisma";
import { buildHiitMedia, hiitMoveSlugs } from "@/features/hiit/ui/move-media";
import { HiitScreen } from "@/features/hiit/ui/hiit-screen";

/**
 * The move data changes only when an exercise or its media is edited: an hour of caching keeps the page fast and the
 * database quiet. The session itself is client side (localStorage), never in this render.
 */
export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getI18n();
  return { title: t("hiit.meta_title"), description: t("hiit.meta_description") };
}

/**
 * Exercise rows of the catalog moves (ids for the saved sessions, thumbnails, database names). A failing query must not
 * break the page: the timer works without it (no thumbnails, and the moves are not saved as exercises; the summary says
 * so after the session).
 */
async function loadMoveMedia(): Promise<HiitMediaMap> {
  try {
    const rows = await prisma.exercise.findMany({
      where: { slugEn: { in: hiitMoveSlugs() } },
      select: { id: true, name: true, nameEn: true, slugEn: true, fullVideoUrl: true, fullVideoImageUrl: true },
    });
    return buildHiitMedia(rows);
  } catch (error) {
    console.error("HIIT page: exercise media unavailable:", error instanceof Error ? error.name : "unknown");
    // Empty: the screens show names without thumbnails, and do not claim a move is missing from the library
    return {};
  }
}

/** Cardio HIIT / Tabata: setup, recovery of an interrupted session, live timer and summary (client side, one controller). */
export default async function HiitPage() {
  const media = await loadMoveMedia();
  return (
    <main className="mx-auto w-full max-w-2xl px-3 pb-4 pt-3 sm:px-6">
      <HiitScreen media={media} />
    </main>
  );
}
