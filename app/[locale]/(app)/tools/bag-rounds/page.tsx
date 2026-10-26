import { Metadata } from "next";
import { getI18n } from "locales/server";
import drillVideos from "data/free-exercise-db/videos.json";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { BagRoundsTrainer } from "@/features/bag-rounds/ui/bag-rounds-trainer";
import { techniqueVideoIds } from "@/features/bag-rounds/model/techniques";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  // A public page: its own canonical, alternates and share card
  return pageMetadata({ locale, path: "/tools/bag-rounds", title: t("bag_rounds.title"), description: t("bag_rounds.subtitle") });
}

export default async function BagRoundsPage() {
  const t = await getI18n();
  return (
    <main className="mx-auto w-full max-w-2xl px-3 py-6 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t("bag_rounds.title")}</h1>
      <p className="mb-6 mt-1 text-sm text-slate-600 dark:text-slate-400">{t("bag_rounds.subtitle")}</p>
      <BagRoundsTrainer videoIds={techniqueVideoIds(drillVideos)} />
    </main>
  );
}
