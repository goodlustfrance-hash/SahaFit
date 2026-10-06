import { getI18n } from "locales/server";

import type { Metadata } from "next";


import { pageMetadata } from "@/shared/lib/page-metadata";
import { paths } from "@/shared/constants/paths";
import { WorkoutStepper } from "@/features/workout-builder";

/** In every language (it was French or English only), with its own canonical and the share image of the language. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  return pageMetadata({ locale, path: paths.workout, title: t("home.services.builder.title"), description: t("home.services.builder.text") });
}

/** The 3-step workout builder (equipment, muscles, exercises), linked from the home page and the "Accueil" tab. */
export default async function WorkoutBuilderPage() {
  return (
    <div className="bg-background text-foreground relative flex flex-col h-full">
      <WorkoutStepper />
    </div>
  );
}
