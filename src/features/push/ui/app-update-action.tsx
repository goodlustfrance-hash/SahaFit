"use client";

import { ExternalLink } from "lucide-react";
import { useCurrentLocale } from "locales/client";

import { DownloadPageFallback, useDownloadPageOpener } from "@/features/android-app/ui/download-page-opener";
import { androidUpdateTexts } from "@/features/android-app/i18n/android-update-texts";

/**
 * The way out of an Android app built without push (reason "app"): saha-fit.com/android out of the app, where the
 * current APK is, through the update banner's opener. No APK link: the fallback's APK hint says to uninstall first (a
 * Google Play copy), which this copy may not need; the page in Chrome tells how to update it.
 */
export function AppUpdateAction() {
  const locale = useCurrentLocale();
  const t = androidUpdateTexts(locale);
  const downloadPage = useDownloadPageOpener(locale, null);

  return (
    <>
      <button className="btn btn-sm btn-warning mt-2 min-h-10 gap-1.5 [overflow-wrap:anywhere]" onClick={downloadPage.open} type="button">
        <ExternalLink aria-hidden className="h-4 w-4 flex-none" />
        {t.reinstall_button}
      </button>
      {/* The fallback is drawn for the Android cards' dark background: the same here, and only when it shows something */}
      <div className="mt-2 overflow-hidden rounded-xl bg-[#17120d] px-3 pb-3 empty:hidden">
        <DownloadPageFallback opening={downloadPage.opening} t={t} />
      </div>
    </>
  );
}
