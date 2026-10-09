import { Metadata } from "next";
import { getI18n } from "locales/server";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { VideoRoutinesPage } from "@/features/hiit/ui/videos/video-routines-page";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  return pageMetadata({ locale, path: "/hiit/videos", title: t("hiit.videos.meta_title"), description: t("hiit.videos.meta_description") });
}

/**
 * Follow-along weight-loss sessions on YouTube (static list, src/features/hiit/model/video-routines.ts). Members only
 * (proxy.ts), and free for every member at every level.
 */
export default async function HiitVideosPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return (
    <main className="mx-auto w-full max-w-3xl px-3 pb-6 pt-3 sm:px-6">
      <VideoRoutinesPage locale={locale} />
    </main>
  );
}
