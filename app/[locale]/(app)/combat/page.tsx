import { Metadata } from "next";
import { getI18n } from "locales/server";

import type { Locale } from "locales/types";

import { CombatHub } from "@/features/combat/ui/combat-hub";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getI18n();
  return { title: t("combat.title"), description: t("combat.subtitle") };
}

export default async function CombatPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return <CombatHub locale={locale} />;
}
