import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { HomePage } from "@/features/home/ui/home-page";

/** The challenge of the day changes at midnight UTC: the page is rendered again every hour. */
export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getI18n();
  return { title: t("home.meta_title"), description: t("home.meta_description") };
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <HomePage locale={locale} />;
}
