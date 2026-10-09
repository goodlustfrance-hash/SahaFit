import { Metadata } from "next";
import { getI18n } from "locales/server";

import { loadHiitMoveMedia } from "./load-move-media.action";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { HiitScreen } from "@/features/hiit/ui/hiit-screen";

/**
 * The move data changes only when an exercise or its media is edited: an hour of caching keeps the page fast and the
 * database quiet. The session itself is client side (localStorage), never in this render.
 */
export const revalidate = 3600;

/** Its own canonical, alternates and share card (pageMetadata): otherwise the page reads as a copy of the home page. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  return pageMetadata({ locale, path: "/hiit", title: t("hiit.meta_title"), description: t("hiit.meta_description") });
}

/**
 * Cardio HIIT / Tabata: setup, recovery of an interrupted session, live timer and summary (client side, one controller).
 * Open to visitors (PUBLIC_PAGES, access.ts): their sessions stay on the device until they sign in.
 * A failing exercise query must not break the page: the timer works without it. The screens then say the library could
 * not be reached (never that a move is missing from it) and read it again from the browser. The data-hiit-media marker
 * lets the service worker tell such a render from a complete one.
 */
export default async function HiitPage() {
  const media = await loadHiitMoveMedia();
  return (
    <main className="mx-auto w-full max-w-2xl px-3 pb-4 pt-3 sm:px-6" data-hiit-media={media ? "ok" : "unavailable"}>
      <HiitScreen media={media} reloadMedia={loadHiitMoveMedia} />
    </main>
  );
}
