"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { useSessionOwner } from "./setup/use-setup-data";
import { RunSetup } from "./setup/run-setup";
import { runDetailHref } from "./running-paths";
import { RecoveryCard } from "./recovery/recovery-card";
import { LiveRunScreen } from "./live/live-run-screen";
import { useRunTracker } from "../service/use-run-tracker";
import { useRunRecoveryStore } from "../service/run-recovery-store";

import type { RunTrackerPhase } from "../service/run-tracker";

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
 * /running: the live screen while a run is prepared or in progress; otherwise the recovery card when unfinished runs
 * exist on this device; otherwise the setup. After the finish, the summary of the run opens (/running/[id]?new=1).
 */
export function RunningScreen() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const router = useRouter();
  const snapshot = useRunTracker();
  const owner = useSessionOwner();
  const recovery = useRunRecoveryStore();
  const [mounted, setMounted] = useState(false);
  const [startedId, setStartedId] = useState<string | null>(null);

  useEffect(() => setMounted(true), []);

  // Remember the run this screen showed in progress, to open its summary when it ends
  useEffect(() => {
    if (STARTED_PHASES.has(snapshot.phase) && snapshot.sessionId) setStartedId(snapshot.sessionId);
  }, [snapshot.phase, snapshot.sessionId]);

  const justFinished = snapshot.phase === "finished" && snapshot.sessionId !== null && snapshot.sessionId === startedId;
  useEffect(() => {
    if (justFinished && snapshot.sessionId) router.replace(runDetailHref(locale, snapshot.sessionId, true));
  }, [justFinished, snapshot.sessionId, locale]);

  // RunBackgroundServices refreshes the list; this only covers a page where it has not run yet
  useEffect(() => {
    if (owner.known && !recovery.checked) void useRunRecoveryStore.getState().refresh(owner.ownerId);
  }, [owner.known, owner.ownerId, recovery.checked]);

  // The server and the first client render agree on a neutral placeholder (the tracker only exists in the browser)
  if (!mounted) return <Placeholder />;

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
  const unfinished = recovery.unfinished.filter((header) => header.id !== snapshot.sessionId);
  if (unfinished.length > 0) return <RecoveryCard runs={unfinished} />;

  return <RunSetup owner={owner} />;
}
