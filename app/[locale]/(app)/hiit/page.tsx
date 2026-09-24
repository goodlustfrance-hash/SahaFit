import { Metadata } from "next";
import { getI18n } from "locales/server";

import { loadHiitMoveMedia } from "./load-move-media.action";

import { getServerUrl } from "@/shared/lib/server-url";
import { SiteConfig } from "@/shared/config/site-config";
import { HiitScreen } from "@/features/hiit/ui/hiit-screen";

/**
 * The move data changes only when an exercise or its media is edited: an hour of caching keeps the page fast and the
 * database quiet. The session itself is client side (localStorage), never in this render.
 */
export const revalidate = 3600;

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
 * Its own canonical, alternates and share card: without them the page inherits the home page's (canonical, hreflang,
 * og:url and title), and reads as a duplicate of it. Nested metadata objects replace the parent's whole: every share field
 * is set here.
 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  const base = getServerUrl();
  const title = t("hiit.meta_title");
  const description = t("hiit.meta_description");
  const canonical = `${base}/${locale}/hiit`;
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
      languages: { ...Object.fromEntries(HREFLANG.map(([code, path]) => [code, `${base}/${path}/hiit`])), "x-default": `${base}/fr/hiit` },
    },
    openGraph: { title, description, url: canonical, siteName: SiteConfig.title, type: "website", images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

/**
 * Cardio HIIT / Tabata: setup, recovery of an interrupted session, live timer and summary (client side, one controller).
 * A failing exercise query must not break the page: the timer works without it. The screens then say the library could
 * not be reached (never that a move is missing from it) and read it again from the browser. The data-hiit-media marker
 * lets the service worker tell such a render from a complete one.
 */
export default async function HiitPage() {
  const media = await loadHiitMoveMedia();
  return (
    <main className="mx-auto w-full max-w-2xl px-3 pb-4 pt-3 sm:px-6" data-hiit-media={media ? "ok" : "unavailable"}>
      <HiitScreen media={media} reloadMedia={loadHiitMoveMedia} />
    </main>
  );
}
