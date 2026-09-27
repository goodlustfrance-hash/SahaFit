import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { getServerUrl } from "@/shared/lib/server-url";

const OG_LOCALES = new Set(["fr", "en", "es", "pt", "ru"]);

/**
 * Metadata of the presentation page. It is the home page of visitors (saha-fit.com/fr) and stays reachable at
 * /decouvrir for the links already sent: both point search engines to the home page.
 */
export async function discoverMetadata(locale: string): Promise<Metadata> {
  const t = await getI18n();
  const url = `${getServerUrl()}/${locale}`;
  const image = `${getServerUrl()}/images/default-og-image_${OG_LOCALES.has(locale) ? locale : locale === "zh-CN" ? "zh" : "en"}.jpg`;

  return {
    title: t("discover.meta_title"),
    description: t("discover.meta_description"),
    alternates: { canonical: url },
    openGraph: { title: t("discover.meta_title"), description: t("discover.meta_description"), url, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title: t("discover.meta_title"), description: t("discover.meta_description"), images: [image] },
  };
}
