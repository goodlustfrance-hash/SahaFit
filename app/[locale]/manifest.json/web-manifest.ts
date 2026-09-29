import { rtlLocales } from "locales/types";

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

/** The splash of the app (src/components/pwa/SplashScreen.tsx): the system splash shows the same colour first. */
const BACKGROUND_COLOR = "#0f0f10";
const THEME_COLOR = "#f59e0b";

/**
 * Web app manifest of one language (/{locale}/manifest.json).
 * - `id` is the same in every language: installing from /fr or /en is the same app, and an update in another language
 *   never makes a second one. "/" is also the identity of the installs made with the former /manifest.json.
 * - `scope` is the whole site, so switching language or opening a page without a locale stays in the app window.
 * - Icons: "any" (the full-bleed square) and "maskable" (logo inside the safe circle, background extended) are separate
 *   files: one image for both is cropped as maskable or too small as "any".
 */
export function webManifest(locale: string) {
  const localizedData = getLocalizedMetadata(locale);
  const hiit = Object.prototype.hasOwnProperty.call(HIIT_LABELS, locale) ? HIIT_LABELS[locale] : hiitFr;

  return {
    id: "/",
    name: localizedData.applicationName,
    short_name: localizedData.applicationName,
    description: localizedData.description,
    lang: locale,
    dir: rtlLocales.includes(locale) ? "rtl" : "ltr",
    start_url: `/${locale}`,
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: BACKGROUND_COLOR,
    theme_color: THEME_COLOR,
    categories: ["health", "fitness", "sports"],
    prefer_related_applications: false,
    icons: [
      { src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long press on the installed app icon (Android): straight to the HIIT timer, which also works offline
    shortcuts: [
      {
        name: hiit.shortcut_name,
        short_name: hiit.shortcut_short_name,
        url: hiitHref(locale),
        icons: [{ src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
