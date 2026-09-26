import { Metadata } from "next";
import { getI18n } from "locales/server";

import { getServerUrl } from "@/shared/lib/server-url";
import { DiscoverPage } from "@/features/discover/ui/discover-page";

const OG_LOCALES = new Set(["fr", "en", "es", "pt", "ru"]);

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  const url = `${getServerUrl()}/${locale}/decouvrir`;
  const image = `${getServerUrl()}/images/default-og-image_${OG_LOCALES.has(locale) ? locale : locale === "zh-CN" ? "zh" : "en"}.jpg`;

  return {
    title: t("discover.meta_title"),
    description: t("discover.meta_description"),
    alternates: { canonical: url },
    openGraph: { title: t("discover.meta_title"), description: t("discover.meta_description"), url, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title: t("discover.meta_title"), description: t("discover.meta_description"), images: [image] },
  };
}

/** saha-fit.com/decouvrir: the page to send to future clients (open to everybody). */
export default async function DiscoverRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <DiscoverPage locale={locale} />;
}
