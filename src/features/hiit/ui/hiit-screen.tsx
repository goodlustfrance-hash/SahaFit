"use client";

import { Suspense, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ChevronRight, Info, Loader2, SearchX } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { VideoRoutinesLink } from "./videos/video-routines-link";
import { useHiitWorkoutSync } from "./use-hiit-workout-sync";
import { metForMove } from "./summary/summary-model";
import { HiitSummary } from "./summary/hiit-summary";
import { secondaryButtonClass } from "./styles";
import { HiitSetup } from "./setup/hiit-setup";
import { HiitRecoveryCard } from "./recovery/hiit-recovery-card";
import { HiitElsewhereCard } from "./recovery/hiit-elsewhere-card";
import { HiitLiveScreen } from "./live/hiit-live-screen";
import { getHiitController, useHiitStore } from "../service/hiit-controller";
import { estimateHiitCalories } from "../model/calories";
import { requestOfflineShell } from "./offline-shell";
import { hiitHref, hiitRepeatFromSearch, hiitSessionFromSearch, hiitSessionHref, hiitVideosHref, showOnHiitPage } from "../hiit-paths";
import { HiitMediaProvider } from "./hiit-media-context";

import type { HiitMediaMap } from "./move-media";

import { cn } from "@/shared/lib/utils";
import { useProfileWeight, useSessionOwner } from "@/features/running/ui/setup/use-setup-data";

/**
 * Server render and first client render (the session only exists in the browser). It carries the page heading and its
 * description, so the server HTML is not a bare spinner; the setup, summary or recovery card replace it with their own.
 */
function Placeholder() {
  const t = useI18n();
  return (
    <div aria-busy className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center text-slate-500 dark:text-slate-400">
      <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">{t("hiit.title")}</h1>
      <p className="max-w-md text-sm leading-relaxed">{t("hiit.subtitle")}</p>
      <Loader2 aria-hidden className="mt-2 h-8 w-8 animate-spin text-amber-500" />
      <p className="text-sm">{t("hiit.loading")}</p>
    </div>
  );
}

/**
 * The service worker caches the /hiit page shell only on a document navigation; a page reached through an in-app link
 * (Tools card, nav) never was, so it would not open offline. It is asked to fetch and keep it (public/sw.js,
 * "cache-page"). Best effort: nothing happens without a controlling worker or a network.
 */
function useOfflineShell() {
  useEffect(() => {
    try {
      const worker = navigator.serviceWorker?.controller;
      if (!worker || navigator.onLine === false) return;
      const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
      // Loaded by a document navigation to this page: the worker already stored it
      if (navigation && new URL(navigation.name).pathname === window.location.pathname) return;
      requestOfflineShell();
    } catch {
      // Caching is an extra: the page works without it
    }
  }, []);
}

/** A finished session whose summary did not open in place (it ended while the user was on another page). */
function LastResultBanner({ id }: { id: string }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  return (
    <button
      className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-emerald-400/60 bg-emerald-50 px-4 py-2 text-start transition hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20"
      onClick={() => showOnHiitPage(hiitSessionHref(locale, id), "push")}
      type="button"
    >
      <CheckCircle2 aria-hidden className="h-6 w-6 flex-none text-emerald-500" />
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-slate-900 dark:text-white">{t("hiit.last_result.title")}</span>
        <span className="block text-sm text-slate-600 dark:text-slate-300">{t("hiit.last_result.open")}</span>
      </span>
      <ChevronRight aria-hidden className="h-5 w-5 flex-none text-emerald-600 rtl:rotate-180 dark:text-emerald-400" />
    </button>
  );
}

function SessionNotFound() {
  const t = useI18n();
  const locale = useCurrentLocale();
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center" role="status">
      <SearchX aria-hidden className="h-12 w-12 text-slate-400" />
      <p className="text-lg font-bold text-slate-900 dark:text-white">{t("hiit.summary.not_found")}</p>
      <p className="max-w-sm text-sm text-slate-500 dark:text-slate-400">{t("hiit.summary.not_found_hint")}</p>
      <button className={cn(secondaryButtonClass, "mt-2")} onClick={() => showOnHiitPage(hiitHref(locale), "push")} type="button">
        {t("hiit.summary.new_session")}
      </button>
    </div>
  );
}

/**
 * /hiit: a session summary when the query asks for one (?session=<id>); the recovery card for a session found
 * interrupted after a reload; the live screen while a session runs or is paused; the placeholder while restore() asks
 * whether another tab holds the stored session, and the "other tab" card when one does; otherwise the setup (prefilled
 * from a past session with ?repeat=<id>). After the finish, the summary opens in place (?session=<id>&new=1, no server request,
 * so offline too). The session itself lives in the controller singleton: leaving the page does not stop it.
 */
function HiitScreenContent() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const search = useSearchParams();
  const run = useHiitStore((state) => state.run);
  const plan = useHiitStore((state) => state.plan);
  const recovered = useHiitStore((state) => state.recovered);
  const result = useHiitStore((state) => state.result);
  const restoring = useHiitStore((state) => state.restoring);
  const elsewhere = useHiitStore((state) => state.elsewhere);
  const owner = useSessionOwner();
  const weight = useProfileWeight(owner);
  const requestSync = useHiitWorkoutSync();
  const [mounted, setMounted] = useState(false);
  /** The run this screen showed in progress (or completed at restore): its end opens its summary. */
  const [followedId, setFollowedId] = useState<string | null>(null);
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  /** restore() is taking back a stored session (lock asked): a run it completes then opens its summary too. */
  const followRestore = useRef(false);
  /** Bumped on controller events, so an entry re-read from the history shows its feeling and calories. */
  const [historyVersion, bumpHistory] = useReducer((value: number) => value + 1, 0);
  useOfflineShell();

  useEffect(() => {
    const controller = getHiitController();
    // A run already in memory was finished in this page earlier (its summary was shown or is offered by the banner)
    const inMemory = controller.store.getState().run !== null;
    // Brings back an interrupted session (paused at its last heartbeat) or completes one found finished after a reload
    const restored = controller.restore();
    if (!inMemory && restored?.status === "finished") setFollowedId(restored.id);
    followRestore.current = !inMemory && controller.store.getState().restoring;
    setMounted(true);
    // Phase events fire at every interval and change no history entry: only the others trigger a re-read
    return controller.subscribe((event) => {
      if (event.type !== "phase") bumpHistory();
    });
  }, []);

  const runId = run?.id ?? null;
  const runStatus = run?.status ?? null;
  useEffect(() => {
    if (runId && runStatus !== "finished") setFollowedId(runId);
  }, [runId, runStatus]);

  // A stored session whose end was reached while the page was closed is completed once its lock is granted, after
  // restore() returned: followed like one completed at once, so its summary opens
  useEffect(() => {
    // The live store value: the render that ran the mount effect still holds restoring=false from before restore()
    if (!followRestore.current || getHiitController().store.getState().restoring) return;
    followRestore.current = false;
    if (runId && runStatus === "finished") setFollowedId(runId);
  }, [restoring, runId, runStatus]);

  // Calories at the finish, only with the real profile weight (the estimate is stored, never the weight)
  const weightKg = (weight.status === "ready" || weight.status === "cached") && weight.weightKg !== null ? weight.weightKg : null;
  useEffect(() => {
    const controller = getHiitController();
    if (weightKg === null) {
      controller.setCalorieEstimator(null);
      return;
    }
    controller.setCalorieEstimator((summary) => estimateHiitCalories(summary, metForMove, weightKg));
    return () => controller.setCalorieEstimator(null);
  }, [weightKg]);

  const justFinished = runId !== null && runStatus === "finished" && result?.id === runId && runId === followedId && openedFor !== runId;
  useEffect(() => {
    if (!justFinished || !runId) return;
    setOpenedFor(runId);
    // In place, without a server request: the summary opens offline too (it is read from this device)
    showOnHiitPage(hiitSessionHref(locale, runId, true), "replace");
  }, [justFinished, runId, locale]);

  const requested = hiitSessionFromSearch(search);
  const repeatId = hiitRepeatFromSearch(search);
  const requestedId = requested?.id ?? null;
  const entry = useMemo(
    () => (mounted && requestedId ? getHiitController().historyEntry(requestedId) : null),
    // The entry is re-read when the controller reports a change (feeling, calories, finish)
    [mounted, requestedId, result, historyVersion],
  );
  const repeatPreset = useMemo(
    () => (mounted && repeatId ? (getHiitController().historyEntry(repeatId)?.settings ?? null) : null),
    [mounted, repeatId],
  );

  // The server and the first client render agree on a neutral placeholder (the session only exists in the browser)
  if (!mounted) return <Placeholder />;

  if (requested) {
    if (!entry) return <SessionNotFound />;
    const signedIn = owner.known && owner.ownerId !== null;
    return (
      <HiitSummary
        entry={entry}
        isNew={requested.isNew}
        key={entry.id}
        ownerKnown={owner.known}
        requestSync={requestSync}
        signedIn={signedIn}
        weight={weight}
      />
    );
  }

  if (justFinished) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center" role="status">
        <CheckCircle2 aria-hidden className="h-12 w-12 text-emerald-500" />
        <p className="text-lg font-bold text-slate-900 dark:text-white">{t("hiit.summary.title_partial")}</p>
      </div>
    );
  }

  if (run && plan && run.status !== "finished") {
    if (recovered && run.status === "paused") return <HiitRecoveryCard plan={plan} run={run} />;
    return <HiitLiveScreen />;
  }

  // A few ms after the load: whether the stored session is this page's to take back, or runs in another tab
  if (restoring && !elsewhere) return <Placeholder />;
  // One session at a time: the one running in another tab or window replaces the setup
  if (elsewhere) {
    return (
      <div className="space-y-4">
        <HiitElsewhereCard elsewhere={elsewhere} />
        <VideoRoutinesLink hint={t("hiit.videos.entry_hint")} href={hiitVideosHref(locale)} title={t("hiit.videos.entry_title")} />
      </div>
    );
  }

  // "Repeat" of a session this device does not keep (done on another device, or older than the local history)
  const repeatMissing = repeatId !== null && repeatPreset === null;
  return (
    <div className="space-y-4">
      {result && <LastResultBanner id={result.id} />}
      {repeatMissing && (
        <p
          className="flex items-start gap-2 rounded-2xl border border-amber-400/60 bg-amber-50 p-3 text-sm font-semibold leading-relaxed text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100"
          role="status"
        >
          <Info aria-hidden className="mt-0.5 h-5 w-5 flex-none text-amber-600 dark:text-amber-400" />
          {t("hiit.repeat_missing")}
        </p>
      )}
      <HiitSetup key={repeatId ?? "last"} preset={repeatPreset} weight={weight} />
      <VideoRoutinesLink hint={t("hiit.videos.entry_hint")} href={hiitVideosHref(locale)} title={t("hiit.videos.entry_title")} />
    </div>
  );
}

interface HiitScreenProps {
  /** Move data read by the page render; null when the exercise library could not be read. */
  media: HiitMediaMap | null;
  /** Reads the library again from the browser (server action), when the render could not. */
  reloadMedia?: () => Promise<HiitMediaMap | null>;
}

/** useSearchParams needs a Suspense boundary (the page is prerendered without its query). */
export function HiitScreen({ media, reloadMedia }: HiitScreenProps) {
  return (
    <HiitMediaProvider media={media} reload={reloadMedia}>
      <Suspense fallback={<Placeholder />}>
        <HiitScreenContent />
      </Suspense>
    </HiitMediaProvider>
  );
}
