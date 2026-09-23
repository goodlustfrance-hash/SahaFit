"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, ChevronLeft, Loader2, Plus } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { RunDetailScreen } from "./summary/run-detail-screen";
import { secondaryButtonClass } from "./styles";
import { useSessionOwner } from "./setup/use-setup-data";
import { RunSetup } from "./setup/run-setup";
import { runDetailHref, runningHref, runSummaryFromSearch, showOnRunningPage } from "./running-paths";
import { RecoveryCard } from "./recovery/recovery-card";
import { HeldElsewhereCard } from "./recovery/held-elsewhere-card";
import { LiveRunScreen } from "./live/live-run-screen";
import { useRunTracker } from "../service/use-run-tracker";
import { useRunRecoveryStore } from "../service/run-recovery-store";

import type { MouseEvent } from "react";
import type { RunTrackerPhase } from "../service/run-tracker";

import { cn } from "@/shared/lib/utils";

/** Phases shown by the live screen (GPS acquisition included: the GPS is already listening). */
const LIVE_PHASES: ReadonlySet<RunTrackerPhase> = new Set(["preparing", "acquiring", "recording", "paused", "finishing"]);
/** Phases of a started run: its end must open its summary. */
const STARTED_PHASES: ReadonlySet<RunTrackerPhase> = new Set(["recording", "paused", "finishing"]);

function Placeholder() {
  const t = useI18n();
  return (
    <div aria-busy className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
      <Loader2 aria-hidden className="h-8 w-8 animate-spin text-amber-500" />
      <p className="text-sm">{t("running.loading")}</p>
    </div>
  );
}

/**
 * Summary of a run on the /running page (?run=<id>): read from the device, so it opens right after a finish made
 * offline. The link back to /running changes the URL in place (no request to the server either).
 */
function RunSummaryView({ id, isNew, runInProgress }: { id: string; isNew: boolean; runInProgress: boolean }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const href = runningHref(locale);

  const backInPlace = (event: MouseEvent<HTMLAnchorElement>) => {
    // A new tab or window (modifier keys, middle click) keeps the normal link
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showOnRunningPage(href, "push");
  };

  return (
    <div className="space-y-4">
      <RunDetailScreen id={id} isNew={isNew} key={id} />
      <Link className={cn(secondaryButtonClass, "w-full !no-underline")} href={href} onClick={backInPlace}>
        {runInProgress ? <ChevronLeft aria-hidden className="h-5 w-5 rtl:rotate-180" /> : <Plus aria-hidden className="h-5 w-5" />}
        {runInProgress ? t("running.mini_bar.back") : t("running.summary.new_run")}
      </Link>
    </div>
  );
}

/**
 * /running: a run summary when the query asks for one (?run=<id>); the live screen while a run is prepared or in
 * progress; a notice when a run is recording in another tab or window; the recovery card when unfinished runs exist on
 * this device; otherwise the setup. After the finish, the summary of the run opens in place (?run=<id>&new=1).
 */
function RunningScreenContent() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const search = useSearchParams();
  const snapshot = useRunTracker();
  const owner = useSessionOwner();
  const recovery = useRunRecoveryStore();
  const [mounted, setMounted] = useState(false);
  const [startedId, setStartedId] = useState<string | null>(null);
  const [summaryOpenedFor, setSummaryOpenedFor] = useState<string | null>(null);
  const requested = runSummaryFromSearch(search);

  useEffect(() => setMounted(true), []);

  // Remember the run this screen showed in progress, to open its summary when it ends
  useEffect(() => {
    if (STARTED_PHASES.has(snapshot.phase) && snapshot.sessionId) setStartedId(snapshot.sessionId);
  }, [snapshot.phase, snapshot.sessionId]);

  const justFinished =
    snapshot.phase === "finished" && snapshot.sessionId !== null && snapshot.sessionId === startedId && snapshot.sessionId !== summaryOpenedFor;
  useEffect(() => {
    if (!justFinished || !snapshot.sessionId) return;
    setSummaryOpenedFor(snapshot.sessionId);
    // In place, without a server request: the summary opens offline too (the run is on the device)
    showOnRunningPage(runDetailHref(locale, snapshot.sessionId, true), "replace");
  }, [justFinished, snapshot.sessionId, locale]);

  // RunBackgroundServices refreshes the list; this only covers a page where it has not run yet
  useEffect(() => {
    if (owner.known && !recovery.checked) void useRunRecoveryStore.getState().refresh(owner.ownerId);
  }, [owner.known, owner.ownerId, recovery.checked]);

  // The server and the first client render agree on a neutral placeholder (the tracker only exists in the browser)
  if (!mounted) return <Placeholder />;

  if (requested) {
    const runInProgress = LIVE_PHASES.has(snapshot.phase) && snapshot.sessionId !== requested.id;
    return <RunSummaryView id={requested.id} isNew={requested.isNew} runInProgress={runInProgress} />;
  }

  if (justFinished) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center" role="status">
        <CheckCircle2 aria-hidden className="h-12 w-12 text-emerald-500" />
        <p className="text-lg font-bold text-slate-900 dark:text-white">{t("running.live.finished")}</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("running.live.opening_summary")}</p>
      </div>
    );
  }

  if (LIVE_PHASES.has(snapshot.phase)) return <LiveRunScreen snapshot={snapshot} />;

  if (!recovery.checked || !owner.known) return <Placeholder />;
  // One recording at a time: a run recorded by another tab or window replaces the setup (and the recovery offers)
  const heldElsewhere = recovery.heldElsewhere.filter((header) => header.id !== snapshot.sessionId);
  if (heldElsewhere.length > 0) return <HeldElsewhereCard ownerId={owner.ownerId} runs={heldElsewhere} />;
  const unfinished = recovery.unfinished.filter((header) => header.id !== snapshot.sessionId);
  if (unfinished.length > 0) return <RecoveryCard runs={unfinished} />;

  return <RunSetup owner={owner} />;
}

/** useSearchParams needs a Suspense boundary (the page is prerendered without its query). */
export function RunningScreen() {
  return (
    <Suspense fallback={<Placeholder />}>
      <RunningScreenContent />
    </Suspense>
  );
}
