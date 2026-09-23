"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, ChevronRight, Footprints } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { isRunningLivePath, runningHref } from "./running-paths";
import { useRunAnnouncements } from "./live/use-run-announcements";
import { useLiveTimes } from "./live/live-clock";
import { useRunTracker } from "../service/use-run-tracker";
import { useRunRecoveryStore } from "../service/run-recovery-store";
import { liveDistanceOf } from "../model/live-distance";
import { formatDistance, formatDuration } from "../model/format";

import { cn } from "@/shared/lib/utils";

/**
 * Global bar of the app pages while a run is prepared or in progress on another page (distance · time · state →
 * /running), or a banner when an unfinished run waits on this device. It sits in the page flow under the header and
 * sticks to the top: it never covers the bottom navigation nor the workout timer bar, which live at the bottom.
 * It also keeps the spoken announcements localized while the runner is away from the live screen.
 */
export function RunningMiniBar() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const pathname = usePathname();
  const snapshot = useRunTracker();
  const unfinished = useRunRecoveryStore((state) => state.unfinished);
  useRunAnnouncements();
  const times = useLiveTimes(snapshot.summary);

  if (isRunningLivePath(pathname)) return null;

  const { phase } = snapshot;
  const active = phase === "recording" || phase === "paused" || phase === "finishing";
  const preparing = phase === "acquiring" || phase === "preparing";

  if (active || preparing) {
    const state =
      phase === "paused"
        ? snapshot.summary?.pauseKind === "auto"
          ? t("running.live.auto_paused")
          : t("running.live.paused")
        : phase === "finishing"
          ? t("running.live.saving")
          : preparing
            ? t("running.mini_bar.preparing")
            : t("running.live.recording");
    return (
      <div className="sticky top-[env(safe-area-inset-top)] z-30 px-2 pt-2 sm:px-4">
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
            {active && snapshot.summary && times ? (
              <span className="block font-mono text-base font-black tabular-nums" dir="ltr">
                {formatDistance(liveDistanceOf(snapshot.summary), locale)} · {formatDuration(times.activeMs)}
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
