"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Pause, Play, WifiOff, Zap } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { getHiitController, useHiitStore } from "../service/hiit-controller";
import { formatCountdown } from "../model/format";
import { useOnline } from "./use-online";
import { useHiitWorkoutSync } from "./use-hiit-workout-sync";
import { useHiitRemoteRater } from "./use-hiit-remote-rater";
import { useHiitCueFormatter } from "./live/use-cue-formatter";
import { selectCountdownSeconds, selectIndex } from "./live/live-state";
import { moveName, phaseLabel } from "./live/cue-texts";
import { hiitHref, isHiitLiveView, isHiitPagePath, showOnHiitPage } from "../hiit-paths";
import { useFormatLabel } from "./labels";

import type { HiitRun } from "../model/types";

import { cn } from "@/shared/lib/utils";
import { getRunTracker } from "@/features/running/service/run-tracker";

const noopSubscribe = () => () => undefined;

/** True after hydration: the controller (a browser singleton) is never created during the server render. */
function useMounted(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

const subscribeRunTracker = (listener: () => void) => getRunTracker().subscribe(listener);
const runBarShown = () => {
  const phase = getRunTracker().getSnapshot().phase;
  return phase !== "idle" && phase !== "finished";
};

/**
 * The running module's bar is shown (a run is prepared or recorded at the same time): both bars stick to the same top
 * edge, so this one stays in the flow under it instead of sliding over it.
 */
function useRunBarShown(): boolean {
  return useSyncExternalStore(subscribeRunTracker, runBarShown, () => false);
}

/**
 * Sends a HIIT session to the server history as soon as it is saved locally (finish, feeling, retry of a failed save),
 * also when the session ends while the user is on another page. The shared queue of useHiitWorkoutSync handles each
 * event once, whatever other HIIT screen listens too. Mounted only while the page holds a HIIT session: the workout sync
 * hook also runs its own sync on mount and every 5 minutes, which the app-wide synchronizer already does the rest of the
 * time. That sync on mount covers a save made just before it mounted (a session completed by restore() at page load).
 */
function HiitSaveSync() {
  useHiitWorkoutSync();
  return null;
}

/**
 * "Tabata · Effort", "0:14 · Burpees" (or "Ensuite : Burpees" during a rest), and the pause / resume button.
 * `onHiitPage`: a summary is open on /hiit, where the live view shows again without a server request (so offline too).
 * Elsewhere the bar is a link to /hiit; offline, that link reloads the page, which pauses the session: the bar says so.
 */
function LiveBar({ run, onHiitPage }: { run: HiitRun; onHiitPage: boolean }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const online = useOnline();
  const formatLabel = useFormatLabel();
  const plan = useHiitStore((state) => state.plan);
  const index = useHiitStore(selectIndex);
  const seconds = useHiitStore(selectCountdownSeconds);
  const runBar = useRunBarShown();
  const paused = run.status === "paused";
  const interval = plan && index >= 0 ? (plan.intervals[index] ?? null) : null;

  const format = formatLabel(run.settings.format);
  const state = paused ? t("hiit.live.paused") : interval ? phaseLabel(t, interval.kind) : t("hiit.live.phase.done");
  const working = interval?.kind === "work";
  const move = moveName(t, locale, working ? interval.move : (interval?.nextMove ?? null), run.catalog);
  const moveText = move ? (working ? move : t("hiit.live.next", { what: move })) : null;
  const controller = getHiitController();
  const offlineReload = !online && !onHiitPage;
  const openClass = "flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2 pe-2 ps-4 text-start !no-underline transition active:bg-black/5";
  const openContent = (
    <>
      <span className={cn("relative flex h-8 w-8 flex-none items-center justify-center rounded-full", paused ? "bg-white/10" : "bg-black/15")}>
        <Zap aria-hidden className="h-4 w-4" />
        {!paused && <span aria-hidden className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] font-black uppercase tracking-widest opacity-80">
          {format} · {state}
        </span>
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="flex-none font-mono text-base font-black tabular-nums" dir="ltr">
            {interval ? formatCountdown(seconds * 1000) : formatCountdown(0)}
          </span>
          {moveText && <span className={cn("truncate text-sm font-semibold", paused && "text-white/90")}>{moveText}</span>}
        </span>
        {offlineReload && (
          <span className={cn("mt-0.5 flex items-start gap-1 text-[11px] font-semibold leading-snug", paused ? "text-white/80" : "text-amber-950/80")}>
            <WifiOff aria-hidden className="mt-px h-3 w-3 flex-none" />
            {t("hiit.live.mini_bar.offline_hint")}
          </span>
        )}
      </span>
      <span className="sr-only">{t("hiit.live.mini_bar.open")}</span>
      <ChevronRight aria-hidden className="h-5 w-5 flex-none rtl:rotate-180" />
    </>
  );

  return (
    <div className={cn("z-30 px-2 pt-2 sm:px-4", !runBar && "sticky top-[env(safe-area-inset-top)] lg:top-16")}>
      <div
        className={cn(
          "flex items-stretch overflow-hidden rounded-2xl shadow-lg",
          paused
            ? "bg-slate-900 text-amber-300 dark:bg-black"
            : "bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] text-amber-950 rtl:bg-gradient-to-l",
        )}
      >
        {onHiitPage ? (
          // Same page: the query changes in place (no server request), like the summary's "back to the session" button
          <button className={openClass} onClick={() => showOnHiitPage(hiitHref(locale), "push")} type="button">
            {openContent}
          </button>
        ) : (
          <Link className={openClass} href={hiitHref(locale)}>
            {openContent}
          </Link>
        )}
        <button
          aria-label={paused ? t("hiit.live.mini_bar.resume") : t("hiit.live.mini_bar.pause")}
          className={cn(
            "flex min-h-12 min-w-12 flex-none items-center justify-center border-s px-3 transition",
            paused ? "border-white/10 text-white hover:bg-white/10 active:bg-white/15" : "border-black/10 hover:bg-black/5 active:bg-black/10",
          )}
          // resume() inside the tap: it unlocks the audio and asks for the wake lock again
          onClick={() => (paused ? controller.resume() : controller.pause())}
          title={paused ? t("hiit.live.mini_bar.resume") : t("hiit.live.mini_bar.pause")}
          type="button"
        >
          {paused ? <Play aria-hidden className="h-5 w-5" fill="currentColor" /> : <Pause aria-hidden className="h-5 w-5" fill="currentColor" />}
        </button>
      </div>
    </div>
  );
}

function HiitMiniBarContent() {
  const pathname = usePathname();
  const search = useSearchParams();
  const run = useHiitStore((state) => state.run);
  // Localized voice while the user is on another page, and the session stored before a reload brought back
  useHiitCueFormatter();
  // Feelings given to sessions the sync already removed locally reach the account (signed in and online)
  useHiitRemoteRater();
  useEffect(() => {
    getHiitController().restore();
  }, []);

  const live = run !== null && (run.status === "running" || run.status === "paused");
  return (
    <>
      {run !== null && <HiitSaveSync />}
      {/* Hidden only where the live screen shows: a summary open on /hiit (?session=) keeps the way back to the session */}
      {live && !isHiitLiveView(pathname, search) && <LiveBar onHiitPage={isHiitPagePath(pathname)} run={run} />}
    </>
  );
}

/**
 * App-wide bar while a HIIT session is running or paused and its live screen is not shown (another page, or a summary
 * open on /hiit): format, phase, countdown of the interval, current move, and a pause / resume button; the bar leads back
 * to /hiit. It sits in the page flow under the header and sticks to the top, never over the bottom navigation. Mounted in
 * the (app) layout, it also restores a session interrupted by a reload, keeps the spoken cues localized, syncs saved
 * sessions to the server history and sends the pending feelings (useHiitRemoteRater).
 */
export function HiitMiniBar() {
  const mounted = useMounted();
  return mounted ? <HiitMiniBarContent /> : null;
}
