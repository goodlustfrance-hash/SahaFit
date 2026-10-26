import { Metadata } from "next";
import { getI18n } from "locales/server";

import type { Locale } from "locales/types";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { CombatHub } from "@/features/combat/ui/combat-hub";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  // A public page: its own canonical, alternates and share card, like the Pilates page
  return pageMetadata({ locale, path: "/combat", title: t("combat.title"), description: t("combat.subtitle") });
}

export default async function CombatPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return <CombatHub locale={locale} />;
}
