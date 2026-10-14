"use client";

import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { Download, ExternalLink, X } from "lucide-react";
import { useCurrentLocale } from "locales/client";

import { bannerState, UPDATE_CHECKED_EVENT } from "../model/update-check";
import { isDebugBuild, updateKind } from "../model/latest-release";
import { fillText } from "../i18n/fill-text";
import { androidUpdateTexts } from "../i18n/android-update-texts";
import { useTrainingSessionActive } from "./use-training-session";
import {
  checkForUpdate,
  closeForThisLaunch,
  dismissVersionCode,
  installedAppVersion,
  openApkDownload,
  readClosedThisLaunch,
  readDismissedVersionCode,
  readStoredUpdateCheck,
} from "./update-check.local";
import { DownloadPageFallback, useDownloadPageOpener } from "./download-page-opener";

import type { AndroidRelease } from "../model/latest-release";

const goldButtonBase =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 px-5 text-sm text-amber-950 shadow-[0_12px_30px_-12px_rgba(245,158,11,0.8)] transition active:scale-[0.98] rtl:bg-gradient-to-l";
const goldButton = `${goldButtonBase} font-black uppercase tracking-wide`;
const closeButton =
  "-me-1 -mt-1 flex h-11 w-11 flex-none items-center justify-center rounded-full text-[#f7f1e8]/60 transition hover:bg-white/10 hover:text-[#f7f1e8]";

/**
 * The Android app's update message (mounted once in the app shell, loaded only inside the Android app): at launch and
 * each time the app comes back to the screen, at most every 6 hours, it asks saha-fit.com for the published version.
 * A newer one: a banner the member can close (until the next version). Below the minimum version: a card over the whole
 * app that cannot be closed (checked at every return, so a lowered minimum frees it at once), except during a run or a
 * HIIT session (a paused one for an hour), where it would cover Pause and Finish: the banner then, closable for this
 * launch only, and the card once the session ends. "Update" opens the APK in a browser tab, which downloads it; Android
 * installs it over the app, data kept. A copy from Google Play cannot take that APK (another signature): a closable card
 * tells how to replace it. Test builds get nothing.
 */
export function AndroidUpdateBanner() {
  const locale = useCurrentLocale();
  const t = androidUpdateTexts(locale);
  const [installedCode, setInstalledCode] = useState<number | null>(null);
  const [release, setRelease] = useState<AndroidRelease | null>(null);
  const [dismissedCode, setDismissedCode] = useState<number | null>(null);
  const [closedCode, setClosedCode] = useState<number | null>(readClosedThisLaunch);
  const [opened, setOpened] = useState(false);
  const installedRef = useRef<number | null>(null);
  const sessionActive = useTrainingSessionActive();
  const downloadPage = useDownloadPageOpener(locale, release?.apkUrl ?? null);

  useEffect(() => {
    let cancelled = false;
    let removeResume: () => void = () => undefined;
    const sync = () => {
      if (cancelled) return;
      setRelease(readStoredUpdateCheck()?.release ?? null);
      setDismissedCode(readDismissedVersionCode());
    };
    const check = () => {
      const blocked = bannerState(readStoredUpdateCheck()?.release ?? null, installedRef.current, null) === "blocking";
      // Offline or saha-fit.com unreachable: the stored answer stays until the next return to the app
      checkForUpdate({ force: blocked }).catch(() => undefined);
    };

    sync();
    window.addEventListener(UPDATE_CHECKED_EVENT, sync);
    installedAppVersion()
      .then(async ({ name, code }) => {
        // A test build of android.yml ("debug-<run>", the test key): no published APK installs over it, so no check
        if (cancelled || isDebugBuild(name)) return;
        installedRef.current = code;
        setInstalledCode(code);
        check();
        const { App } = await import("@capacitor/app");
        const handle = await App.addListener("resume", check);
        if (cancelled) void handle.remove();
        else removeResume = () => void handle.remove();
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      window.removeEventListener(UPDATE_CHECKED_EVENT, sync);
      removeResume();
    };
  }, []);

  // Chosen again whenever a run or a HIIT session starts or ends (or a paused one turns an hour old)
  const state = bannerState(release, installedCode, dismissedCode, sessionActive, closedCode);
  if (state === "hidden" || !release) return null;

  const update = () => {
    setOpened(true);
    openApkDownload(release.apkUrl).catch(() => window.open(release.apkUrl, "_blank"));
  };

  if (state === "blocking") {
    return createPortal(
      <div
        aria-describedby="android-update-required-text"
        aria-labelledby="android-update-required-title"
        aria-modal="true"
        className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#0b0a09] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))] text-[#f7f1e8] [color-scheme:dark]"
        role="alertdialog"
      >
        <div className="w-full max-w-sm break-words rounded-3xl border border-amber-400/30 bg-gradient-to-br from-[#2a1d10] via-[#17120d] to-[#0f0c0a] p-6 text-center shadow-2xl rtl:bg-gradient-to-bl">
          <span aria-hidden className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
            <Download className="h-7 w-7" />
          </span>
          <h2 className="text-xl font-black uppercase tracking-tight" id="android-update-required-title">
            {t.required_title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#f7f1e8]/80" id="android-update-required-text">
            {fillText(t.required_text, { version: release.versionName })}
          </p>
          {/* The only way on: focused at once, for screen readers and keyboards too */}
          <button autoFocus className={`${goldButton} mt-5 w-full`} onClick={update} type="button">
            <Download aria-hidden className="h-5 w-5" />
            {t.update_button}
          </button>
          <p className="mt-3 text-xs leading-relaxed text-[#f7f1e8]/60">{t.install_hint}</p>
          <p className="mt-1 text-xs leading-relaxed text-[#f7f1e8]/60">{t.samsung_hint}</p>
        </div>
      </div>,
      document.body,
    );
  }

  // "Later": closes the banner (or the reinstall card) until the next version. A required update's banner (during a
  // session) closes for this launch only, never stored: it shows again at the next launch, and blocks once the session ends
  const dismiss = () => {
    closeForThisLaunch(release.versionCode);
    setClosedCode(release.versionCode);
    if (updateKind(release, installedCode) === "required") return;
    dismissVersionCode(release.versionCode);
    setDismissedCode(release.versionCode);
  };

  if (state === "reinstall") {
    return (
      <aside
        aria-labelledby="android-reinstall-title"
        className="mx-3 mt-2 break-words rounded-2xl border border-amber-400/40 bg-gradient-to-br from-[#2a1d10] to-[#0f0c0a] p-3 text-[#f7f1e8] shadow-lg rtl:bg-gradient-to-bl"
      >
        <div className="flex items-start gap-3">
          <span aria-hidden className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
            <Download className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold" id="android-reinstall-title">
              {t.reinstall_title}
            </p>
            <p className="text-sm leading-relaxed text-[#f7f1e8]/75">{t.reinstall_text}</p>
          </div>
          <button aria-label={t.later_button} className={closeButton} onClick={dismiss} title={t.later_button} type="button">
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>
        {/* Full width under the text: the address never squeezes into the text column of a 390 px screen */}
        <button className={`${goldButtonBase} mt-3 w-full font-bold [overflow-wrap:anywhere]`} onClick={downloadPage.open} type="button">
          <ExternalLink aria-hidden className="h-4 w-4 flex-none" />
          {t.reinstall_button}
        </button>
        <DownloadPageFallback opening={downloadPage.opening} t={t} />
      </aside>
    );
  }

  return (
    <aside
      aria-labelledby="android-update-banner-title"
      className="mx-3 mt-2 flex items-start gap-3 break-words rounded-2xl border border-amber-400/40 bg-gradient-to-br from-[#2a1d10] to-[#0f0c0a] p-3 text-[#f7f1e8] shadow-lg rtl:bg-gradient-to-bl"
    >
      <span aria-hidden className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
        <Download className="h-5 w-5" />
      </span>
      <div aria-live="polite" className="min-w-0 flex-1">
        <p className="font-bold" id="android-update-banner-title">
          {t.banner_title}
        </p>
        <p className="text-sm text-[#f7f1e8]/75">{fillText(t.banner_text, { version: release.versionName })}</p>
        <button className={`${goldButton} mt-2`} onClick={update} type="button">
          {t.update_button}
        </button>
        {opened && (
          <>
            <p className="mt-2 text-xs leading-relaxed text-[#f7f1e8]/60">{t.install_hint}</p>
            <p className="mt-1 text-xs leading-relaxed text-[#f7f1e8]/60">{t.samsung_hint}</p>
          </>
        )}
      </div>
      <button aria-label={t.later_button} className={closeButton} onClick={dismiss} title={t.later_button} type="button">
        <X aria-hidden className="h-5 w-5" />
      </button>
    </aside>
  );
}
