"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, ExternalLink, LoaderCircle, RefreshCw, Smartphone } from "lucide-react";
import { useCurrentLocale } from "locales/client";

import { updateKind, versionLabel } from "../model/latest-release";
import { fillText } from "../i18n/fill-text";
import { androidUpdateTexts } from "../i18n/android-update-texts";
import { checkForUpdate, installedAppVersion, openApkDownload } from "./update-check.local";
import { DownloadPageFallback, useDownloadPageOpener } from "./download-page-opener";

import type { AndroidRelease, UpdateKind } from "../model/latest-release";

type Status = "idle" | "checking" | "up_to_date" | "available" | "reinstall" | "failed";

/** What the panel shows for a newer release: the update, or how to replace a copy it cannot update (Google Play). */
const statusOf = (kind: UpdateKind): Status => (kind === "none" ? "up_to_date" : kind === "reinstall" ? "reinstall" : "available");

/**
 * saha-fit.com/android opened inside the Android app: no download of itself, but the installed version and a check for
 * a newer one (the same check as the update banner, which it updates too). `release` is the one the server read.
 */
export function InstalledAppPanel({ release: initialRelease }: { release: AndroidRelease | null }) {
  const locale = useCurrentLocale();
  const t = androidUpdateTexts(locale);
  const [installed, setInstalled] = useState<{ name: string; code: number | null } | null>(null);
  const [release, setRelease] = useState(initialRelease);
  const [status, setStatus] = useState<Status>("idle");
  const [opened, setOpened] = useState(false);
  // In Chrome, not in this app: the downloaded file stays there once this copy is uninstalled
  const downloadPage = useDownloadPageOpener(locale, release?.apkUrl ?? null);

  useEffect(() => {
    let cancelled = false;
    installedAppVersion()
      .then((version) => {
        if (cancelled) return;
        setInstalled(version);
        const kind = updateKind(initialRelease, version.code);
        if (kind !== "none") setStatus(statusOf(kind));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [initialRelease]);

  const check = async () => {
    setStatus("checking");
    try {
      const latest = (await checkForUpdate({ force: true }))?.release ?? null;
      setRelease(latest);
      setStatus(statusOf(updateKind(latest, installed?.code ?? null)));
    } catch {
      setStatus("failed");
    }
  };

  const installedLabel = installed?.code ? versionLabel(installed.name, installed.code) : (installed?.name ?? "");

  const update = () => {
    if (!release) return;
    setOpened(true);
    openApkDownload(release.apkUrl).catch(() => window.open(release.apkUrl, "_blank"));
  };

  return (
    <div className="break-words rounded-3xl border border-amber-400/30 bg-gradient-to-br from-[#2a1d10] via-[#17120d] to-[#0f0c0a] p-5 text-center shadow-[0_30px_60px_-30px_rgba(245,158,11,0.45)] rtl:bg-gradient-to-bl">
      <span aria-hidden className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
        <Smartphone className="h-6 w-6" />
      </span>
      <h2 className="text-lg font-black uppercase tracking-tight">{t.in_app_title}</h2>
      {installed && (
        <p className="mt-1 text-sm text-[#f7f1e8]/70">
          {fillText(t.installed_version, { version: installedLabel })}
        </p>
      )}

      <div aria-live="polite" className="mt-4 space-y-3">
        {status === "reinstall" ? (
          <>
            <p className="text-sm font-semibold text-amber-300">{t.reinstall_title}</p>
            <p className="text-sm leading-relaxed text-[#f7f1e8]/75">{t.reinstall_text}</p>
            <button
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 px-6 text-base font-bold text-amber-950 transition [overflow-wrap:anywhere] active:scale-[0.98] rtl:bg-gradient-to-l"
              onClick={downloadPage.open}
              type="button"
            >
              <ExternalLink aria-hidden className="h-5 w-5 flex-none" />
              {t.reinstall_button}
            </button>
            <DownloadPageFallback opening={downloadPage.opening} t={t} />
          </>
        ) : status === "available" && release ? (
          <>
            <p className="text-sm font-semibold text-amber-300">{fillText(t.update_available, { version: release.versionName })}</p>
            <button
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 px-6 text-base font-black uppercase tracking-wide text-amber-950 transition active:scale-[0.98] rtl:bg-gradient-to-l"
              onClick={update}
              type="button"
            >
              <Download aria-hidden className="h-5 w-5" />
              {t.update_button}
            </button>
            {opened && <p className="text-xs leading-relaxed text-[#f7f1e8]/60">{t.install_hint}</p>}
          </>
        ) : (
          <>
            <button
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-amber-400/50 px-6 text-base font-bold text-amber-200 transition hover:bg-amber-400/10 disabled:opacity-60"
              disabled={status === "checking"}
              onClick={check}
              type="button"
            >
              {status === "checking" ? <LoaderCircle aria-hidden className="h-5 w-5 animate-spin" /> : <RefreshCw aria-hidden className="h-5 w-5" />}
              {status === "checking" ? t.checking : t.check_button}
            </button>
            {status === "up_to_date" && (
              <p className="flex items-center justify-center gap-2 text-sm font-medium text-emerald-300">
                <CheckCircle2 aria-hidden className="h-4 w-4 flex-none" />
                {t.up_to_date}
              </p>
            )}
            {status === "failed" && <p className="text-sm text-red-300">{t.check_failed}</p>}
          </>
        )}
      </div>
    </div>
  );
}
