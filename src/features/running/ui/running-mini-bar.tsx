"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, ChevronRight, Footprints, X } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { isRunningLiveView, runningHref } from "./running-paths";
import { useRunAnnouncements } from "./live/use-run-announcements";
import { useLiveTimes } from "./live/live-clock";
import { useAcquisitionMinutesLeft } from "./live/acquisition-limit";
import { useRunTracker } from "../service/use-run-tracker";
import { getRunTracker } from "../service/run-tracker";
import { useRunRecoveryStore } from "../service/run-recovery-store";
import { formatDistance, formatDuration } from "../model/format";
import { shownRunDistance } from "./format-ui";

import type { RunTrackerSnapshot } from "../service/run-tracker";

import { cn } from "@/shared/lib/utils";

/**
 * Global bar of the app pages while a run is prepared or in progress on another page (distance · time · state →
 * /running), or a banner when an unfinished run waits on this device. It sits in the page flow under the header and
 * sticks to the top: it never covers the bottom navigation nor the workout timer bar, which live at the bottom.
 * It also keeps the spoken announcements localized while the runner is away from the live screen.
 *
 * During the GPS preparation the location is already on although nothing is recorded: the bar says so and offers to
 * stop it at once (the tracker also stops it by itself after a while without a start).
 */
export function RunningMiniBar() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const pathname = usePathname();
  const search = useSearchParams();
  const snapshot = useRunTracker();
  const unfinished = useRunRecoveryStore((state) => state.unfinished);
  useRunAnnouncements();
  const times = useLiveTimes(snapshot.summary);

  // Hidden only where the live screen is displayed (a run summary open on /running keeps the bar)
  if (isRunningLiveView(pathname, search)) return null;

  const { phase } = snapshot;
  const active = phase === "recording" || phase === "paused" || phase === "finishing";
  const preparing = phase === "acquiring" || phase === "preparing";

  if (preparing) return <PreparationBar snapshot={snapshot} />;

  if (active) {
    const state =
      phase === "paused"
        ? snapshot.summary?.pauseKind === "auto"
          ? t("running.live.auto_paused")
          : t("running.live.paused")
        : phase === "finishing"
          ? t("running.live.saving")
          : t("running.live.recording");
    const shown = snapshot.summary ? shownRunDistance(snapshot.summary, snapshot.config?.mode) : null;
    return (
      <div className="sticky top-[env(safe-area-inset-top)] z-30 px-2 pt-2 sm:px-4 lg:top-16">
        <Link
          className={cn(
            "flex min-h-12 items-center gap-3 rounded-2xl px-4 py-2 shadow-lg !no-underline transition active:scale-[0.99]",
            phase === "recording" ? "bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] text-amber-950" : "bg-slate-900 text-amber-300 dark:bg-black",
          )}
          href={runningHref(locale)}
        >
          <span className="relative flex h-8 w-8 flex-none items-center justify-center rounded-full bg-black/15">
            <Footprints aria-hidden className="h-4 w-4" />
            {phase === "recording" && <span aria-hidden className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-black uppercase tracking-widest opacity-80">{state}</span>
            {shown && times ? (
              <span className="flex min-w-0 items-baseline gap-2">
                <span className="flex-none font-mono text-base font-black tabular-nums" dir="ltr">
                  {formatDistance(shown.meters, locale)} · {formatDuration(times.activeMs)}
                </span>
                {shown.unmeasured && (
                  <span className="truncate text-xs font-semibold opacity-80">
                    {shown.unmeasured === "treadmill" ? t("running.mini_bar.distance_treadmill") : t("running.mini_bar.distance_no_gps")}
                  </span>
                )}
              </span>
            ) : (
              <span className="block truncate text-sm font-semibold">{t("running.mini_bar.back")}</span>
            )}
          </span>
          <span className="sr-only">{t("running.mini_bar.open")}</span>
          <ChevronRight aria-hidden className="h-5 w-5 flex-none rtl:rotate-180" />
        </Link>
      </div>
    );
  }

  const waiting = unfinished.filter((header) => header.id !== snapshot.sessionId);
  if (waiting.length === 0) return null;
  return (
    <div className="px-2 pt-2 sm:px-4">
      <Link
        className="flex min-h-12 items-center gap-3 rounded-2xl border border-amber-500/60 bg-amber-50 px-4 py-2 text-amber-950 !no-underline dark:bg-amber-500/10 dark:text-amber-100"
        href={runningHref(locale)}
      >
        <AlertTriangle aria-hidden className="h-5 w-5 flex-none text-amber-600 dark:text-amber-400" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">{t("running.mini_bar.recovery_title")}</span>
          <span className="block text-xs opacity-80">{t("running.mini_bar.recovery_hint")}</span>
        </span>
        <ChevronRight aria-hidden className="h-5 w-5 flex-none rtl:rotate-180" />
      </Link>
    </div>
  );
}

/** Preparation left open on another page: the GPS is on, nothing is recorded. Back to it, or stop it here. */
function PreparationBar({ snapshot }: { snapshot: RunTrackerSnapshot }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  // A treadmill run ("preparing") never uses the location
  const gps = snapshot.phase === "acquiring";
  const minutesLeft = useAcquisitionMinutesLeft(gps ? snapshot.acquisition.endsAt : null);
  const stopLabel = gps ? t("running.mini_bar.stop_gps") : t("running.acquisition.cancel");
  return (
    <div className="sticky top-[env(safe-area-inset-top)] z-30 px-2 pt-2 sm:px-4 lg:top-16">
      <div className="flex items-stretch overflow-hidden rounded-2xl bg-slate-900 text-amber-300 shadow-lg dark:bg-black">
        <Link className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2 pe-2 ps-4 !no-underline transition active:bg-white/5" href={runningHref(locale)}>
          <span className="relative flex h-8 w-8 flex-none items-center justify-center rounded-full bg-white/10">
            <Footprints aria-hidden className="h-4 w-4" />
            {gps && <span aria-hidden className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[11px] font-black uppercase tracking-widest opacity-90">
              {gps ? t("running.mini_bar.preparing") : t("running.acquisition.title")}
            </span>
            <span className="block truncate text-sm font-semibold text-white/90">
              {gps && minutesLeft !== null
                ? t("running.mini_bar.auto_stop", { duration: t("running.units.minutes", { n: minutesLeft }) })
                : t("running.mini_bar.back")}
            </span>
          </span>
          <span className="sr-only">{t("running.mini_bar.open")}</span>
          <ChevronRight aria-hidden className="h-5 w-5 flex-none rtl:rotate-180" />
        </Link>
        <button
          aria-label={stopLabel}
          className="flex min-h-12 min-w-12 flex-none items-center justify-center gap-1.5 border-s border-white/10 px-3 text-sm font-bold text-white transition hover:bg-white/10 active:bg-white/15"
          onClick={() => getRunTracker().cancelPreparation()}
          type="button"
        >
          <X aria-hidden className="h-5 w-5" />
          <span>{gps ? t("running.mini_bar.stop") : t("running.acquisition.cancel")}</span>
        </button>
      </div>
    </div>
  );
}
