import type { Metadata } from "next";

import { getServerUrl } from "@/shared/lib/server-url";
import { DEFAULT_LOCALE } from "@/shared/constants/locale-preference";
import { SiteConfig } from "@/shared/config/site-config";

/** Locales listed in the sitemap, with their hreflang codes (same list as the site's other alternates). */
const HREFLANG: ReadonlyArray<[string, string]> = [
  ["fr-FR", "fr"],
  ["en-US", "en"],
  ["es-ES", "es"],
  ["pt-PT", "pt"],
  ["ru-RU", "ru"],
  ["zh-CN", "zh-CN"],
  ["ar", "ar"],
];

/**
 * hreflang alternates of a page of the site (`path` without the locale), x-default on the French page. Not the address
 * without a locale: proxy.ts serves it as the French page under another address (rewrite), a duplicate that search
 * engines then took as the canonical of the French page.
 */
export function languageAlternates(path: string): Record<string, string> {
  const base = getServerUrl();
  return {
    ...Object.fromEntries(HREFLANG.map(([code, prefix]) => [code, `${base}/${prefix}${path}`])),
    "x-default": `${base}/${DEFAULT_LOCALE}${path}`,
  };
}

/** Open Graph locales of the site's pages (the root layout's are replaced here, since openGraph is set as a whole). */
export const OG_LOCALE: Record<string, string> = { fr: "fr_FR", en: "en_US", es: "es_ES", pt: "pt_PT", ru: "ru_RU", "zh-CN": "zh_CN", ar: "ar_AR" };

/** Share images that exist (public/images/default-og-image_<name>.jpg). */
const OG_IMAGE: Record<string, string> = { fr: "fr", en: "en", es: "es", pt: "pt", ru: "ru", "zh-CN": "zh", ar: "ar" };

/**
 * Canonical, alternates and share card of a page (`path` without the locale, e.g. "/hiit"): without them a page inherits
 * the home page's (canonical, hreflang, og:url and title) and reads as a duplicate of it. Nested metadata objects replace
 * the parent's whole: every share field is set here.
 */
export function pageMetadata(options: { locale: string; path: string; title: string; description: string }): Metadata {
  const { locale, path, title, description } = options;
  const base = getServerUrl();
  const canonical = `${base}/${locale}${path}`;
  const image = {
    url: `${base}/images/default-og-image_${OG_IMAGE[locale] ?? "en"}.jpg`,
    width: SiteConfig.seo.ogImage.width,
    height: SiteConfig.seo.ogImage.height,
    alt: title,
  };
  return {
    title,
    description,
    alternates: {
      canonical,
      languages: languageAlternates(path),
    },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: SiteConfig.title,
      type: "website",
      locale: OG_LOCALE[locale] ?? "en_US",
      alternateLocale: Object.entries(OG_LOCALE)
        .filter(([code]) => code !== locale)
        .map(([, ogLocale]) => ogLocale),
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
