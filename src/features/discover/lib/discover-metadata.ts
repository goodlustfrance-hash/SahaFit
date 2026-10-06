import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { pageMetadata } from "@/shared/lib/page-metadata";

/**
 * Metadata of the presentation page. It is the home page of visitors (saha-fit.com/fr) and stays reachable at
 * /decouvrir for the links already sent: both point search engines to the home page.
 */
export async function discoverMetadata(locale: string): Promise<Metadata> {
  const t = await getI18n();
  // The home page of every language, with its alternates in the other languages
  return pageMetadata({ locale, path: "", title: t("discover.meta_title"), description: t("discover.meta_description") });
}
