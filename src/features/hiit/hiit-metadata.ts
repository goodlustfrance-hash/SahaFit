import type { Metadata } from "next";

import { getServerUrl } from "@/shared/lib/server-url";
import { SiteConfig } from "@/shared/config/site-config";

/** Locales listed in the sitemap, with their hreflang codes (same list as the site's other alternates). */
const HREFLANG: ReadonlyArray<[string, string]> = [
  ["fr-FR", "fr"],
  ["en-US", "en"],
  ["es-ES", "es"],
  ["pt-PT", "pt"],
  ["ru-RU", "ru"],
  ["zh-CN", "zh-CN"],
];

/** Share images that exist (public/images/default-og-image_<name>.jpg); Arabic has none and uses the English one. */
const OG_IMAGE: Record<string, string> = { fr: "fr", en: "en", es: "es", pt: "pt", ru: "ru", "zh-CN": "zh" };

/**
 * Canonical, alternates and share card of a page of the HIIT module (`path` without the locale, e.g. "/hiit"): without
 * them a page inherits the home page's (canonical, hreflang, og:url and title) and reads as a duplicate of it. Nested
 * metadata objects replace the parent's whole: every share field is set here.
 */
export function hiitPageMetadata(options: { locale: string; path: string; title: string; description: string }): Metadata {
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
      // x-default without a locale, like the rest of the site: the middleware picks the visitor's language
      languages: { ...Object.fromEntries(HREFLANG.map(([code, prefix]) => [code, `${base}/${prefix}${path}`])), "x-default": `${base}${path}` },
    },
    openGraph: { title, description, url: canonical, siteName: SiteConfig.title, type: "website", images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
