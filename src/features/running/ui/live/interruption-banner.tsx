"use client";

import Link from "next/link";
import { ChevronRight, Download, SatelliteDish, X } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { formatDistance, formatDuration } from "../../model/format";
import { interruptionView } from "./interruption-view";
import { secondaryButtonClass } from "../styles";

import type { LiveInterruption } from "../../service/run-tracker";

import { cn } from "@/shared/lib/utils";
import { paths } from "@/shared/constants/paths";

interface InterruptionBannerProps {
  interruption: LiveInterruption;
  /** Chrome on Android: the help names it and links to the SahaFit app for Android (android-web.ts). */
  androidWeb: boolean;
  onDismiss(): void;
}

/**
 * Back on the live screen after the page was hidden (screen off, another app): how long the browser did not follow the
 * run and the straight line between the last position before and the first one after, which is never counted (the
 * summary lists the same gap). Shown at the top until the runner closes it; the tracker said it with a short cue.
 */
export function InterruptionBanner({ interruption, androidWeb, onDismiss }: InterruptionBannerProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const view = interruptionView(interruption);

  const distance =
    view.distance.kind === "straight_line"
      ? t("running.interruption.distance", { distance: formatDistance(view.distance.meters, locale) })
      : view.distance.kind === "measuring"
        ? t("running.interruption.measuring")
        : t("running.interruption.no_distance");

  return (
    <section
      className="relative rounded-2xl border border-rose-300 bg-rose-50 p-4 pe-14 text-sm text-rose-950 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-100"
      role="alert"
    >
      <button
        aria-label={t("running.interruption.dismiss")}
        className="absolute end-2 top-2 flex h-11 w-11 items-center justify-center rounded-full text-rose-800 transition hover:bg-rose-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-500 dark:text-rose-200 dark:hover:bg-rose-500/20"
        onClick={onDismiss}
        type="button"
      >
        <X aria-hidden className="h-5 w-5" />
      </button>
      <div className="flex gap-3">
        <SatelliteDish aria-hidden className="mt-0.5 h-5 w-5 flex-none" />
        <div className="min-w-0 space-y-1">
          <p className="font-bold">{t("running.interruption.title", { duration: formatDuration(view.durationMs) })}</p>
          <p className="font-semibold">{distance}</p>
          <p className="leading-relaxed opacity-90">{androidWeb ? t("running.interruption.help_android") : t("running.interruption.help")}</p>
        </div>
      </div>
      {androidWeb && (
        <Link
          className={cn(secondaryButtonClass, "mt-3 w-full border-rose-300 text-sm text-rose-900 !no-underline dark:border-rose-500/40 dark:text-rose-100")}
          href={`/${locale}${paths.androidApp}`}
        >
          <Download aria-hidden className="h-4 w-4" />
          {t("running.android_web.app_link")}
          <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
        </Link>
      )}
    </section>
  );
}
