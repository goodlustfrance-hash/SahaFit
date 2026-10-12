"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { DOWNLOAD_PAGE_LINK } from "../model/latest-release";
import { openDownloadPageOutside } from "./update-check.local";

import type { AndroidUpdateTexts } from "../i18n/android-update.fr";
import type { DownloadPageOpening } from "./update-check.local";

/** "saha-fit.com/android": what the member types, shorter than the link it copies. */
const DOWNLOAD_PAGE_ADDRESS = DOWNLOAD_PAGE_LINK.replace(/^https:\/\//, "");

/**
 * The reinstall button's action: saha-fit.com/android out of the app (openDownloadPageOutside), and how it went, for
 * DownloadPageFallback. `apkUrl`: the release's APK, handed to Chrome by a copy without the Browser plugin.
 */
export function useDownloadPageOpener(locale: string, apkUrl: string | null) {
  const [opening, setOpening] = useState<DownloadPageOpening | null>(null);
  const open = () => {
    void openDownloadPageOutside(locale, apkUrl).then(setOpening);
  };
  return { opening, open };
}

/**
 * Under the reinstall button, for a copy without the Browser plugin: the APK downloading in Chrome, or the address to
 * open in Chrome by hand (selected at a tap, with a copy button when the WebView allows it). Nothing after a Chrome tab.
 */
export function DownloadPageFallback({ opening, t }: { opening: DownloadPageOpening | null; t: AndroidUpdateTexts }) {
  const [copied, setCopied] = useState(false);

  if (opening === "apk") {
    return (
      <p className="mt-3 text-xs leading-relaxed text-[#f7f1e8]/70" role="status">
        {t.reinstall_apk_hint}
      </p>
    );
  }
  if (opening !== "copy") return null;

  const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
  const copy = () => {
    clipboard?.writeText(DOWNLOAD_PAGE_LINK).then(
      () => setCopied(true),
      // Refused by the WebView: the address stays there to select
      () => undefined,
    );
  };

  return (
    <div className="mt-3 rounded-xl border border-amber-400/30 bg-black/30 p-3 text-start" role="status">
      <p className="text-sm leading-relaxed text-[#f7f1e8]/80">{t.open_in_chrome}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 select-all rounded-lg bg-white/10 px-3 py-2 font-mono text-sm text-amber-200 [overflow-wrap:anywhere]" dir="ltr">
          {DOWNLOAD_PAGE_ADDRESS}
        </code>
        {clipboard && (
          <button
            className="inline-flex min-h-11 flex-none items-center justify-center gap-1.5 rounded-full border border-amber-400/50 px-4 text-xs font-bold text-amber-200 transition hover:bg-amber-400/10"
            onClick={copy}
            type="button"
          >
            {copied ? <Check aria-hidden className="h-4 w-4" /> : <Copy aria-hidden className="h-4 w-4" />}
            {copied ? t.link_copied : t.copy_link}
          </button>
        )}
      </div>
    </div>
  );
}
