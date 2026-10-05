import { Metadata } from "next";
import { getI18n } from "locales/server";

import type { Locale } from "locales/types";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { PilatesHub } from "@/features/pilates/ui/pilates-hub";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  // Its own canonical and share card, not the home page's
  return pageMetadata({ locale, path: "/pilates", title: t("pilates.meta_title"), description: t("pilates.meta_description") });
}

/** The Pilates page: moves with pictures and videos, programs, principles (src/features/pilates). */
export default async function PilatesPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return <PilatesHub locale={locale} />;
}
