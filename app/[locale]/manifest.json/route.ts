import { NextRequest } from "next/server";

import { getLocalizedMetadata } from "@/shared/config/localized-metadata";
import { hiitZhCn } from "@/features/hiit/i18n/hiit.zh-CN";
import { hiitRu } from "@/features/hiit/i18n/hiit.ru";
import { hiitPt } from "@/features/hiit/i18n/hiit.pt";
import { hiitFr } from "@/features/hiit/i18n/hiit.fr";
import { hiitEs } from "@/features/hiit/i18n/hiit.es";
import { hiitEn } from "@/features/hiit/i18n/hiit.en";
import { hiitAr } from "@/features/hiit/i18n/hiit.ar";
import { hiitHref } from "@/features/hiit/hiit-paths";

/** Labels of the app shortcuts, per locale (the route has no i18n context: the dictionaries are read directly). */
const HIIT_LABELS: Record<string, { shortcut_name: string; shortcut_short_name: string }> = {
  en: hiitEn,
  fr: hiitFr,
  es: hiitEs,
  pt: hiitPt,
  ru: hiitRu,
  "zh-CN": hiitZhCn,
  ar: hiitAr,
};

export async function GET(request: NextRequest, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const localizedData = getLocalizedMetadata(locale);
  const hiit = Object.prototype.hasOwnProperty.call(HIIT_LABELS, locale) ? HIIT_LABELS[locale] : hiitFr;

  const manifest = {
    background_color: "#f3f4f6",
    categories: ["health", "fitness", "sports"],
    description: localizedData.description,
    display: "standalone",
    icons: [
      {
        src: "/images/favicon-16x16.png",
        sizes: "16x16",
        type: "image/png",
      },
      {
        src: "/images/favicon-32x32.png",
        sizes: "32x32",
        type: "image/png",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
        purpose: "any maskable",
      },
      {
        src: "/android-chrome-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any maskable",
      },
      {
        src: "/android-chrome-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any maskable",
      },
    ],
    lang: locale,
    name: localizedData.applicationName,
    orientation: "portrait",
    scope: `/${locale}/`,
    short_name: localizedData.applicationName,
    // Long press on the installed app icon (Android): straight to the HIIT timer, inside the scope of the app
    shortcuts: [
      {
        name: hiit.shortcut_name,
        short_name: hiit.shortcut_short_name,
        url: hiitHref(locale),
        icons: [{ src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
    start_url: `/${locale}/`,
    theme_color: "#f59e0b",
  };

  return new Response(JSON.stringify(manifest, null, 2), {
    headers: {
      "Content-Type": "application/json",
    },
  });
}
