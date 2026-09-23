"use client";

import { useState } from "react";
import { AlertTriangle, Flag, Loader2, Play, Trash2 } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { useTrackerErrorText } from "../use-tracker-error-text";
import { useModeLabel } from "../use-mode-label";
import { primaryButtonClass, secondaryButtonClass } from "../styles";
import { runDetailHref, showOnRunningPage } from "../running-paths";
import { startWithMotionPermission } from "../motion-permission";
import { shownRunDistance } from "../format-ui";
import { getRunTracker } from "../../service/run-tracker";
import { getRunRepository } from "../../service/run-storage";
import { useRunRecoveryStore } from "../../service/run-recovery-store";
import { formatDistance, formatDuration } from "../../model/format";

import type { RunSessionHeader } from "../../model/types";

import { cn } from "@/shared/lib/utils";

type Busy = "resume" | "finish" | "delete" | null;

/** The tracker notifies the background services too; refreshing here keeps the card right on its own. */
const refreshRecovery = () => {
  const store = useRunRecoveryStore.getState();
  return store.refresh(store.ownerId ?? null);
};

/**
 * A run that was not finished (app closed, reloaded, crashed). Nothing is decided without the runner:
 * resume it (the interruption becomes a gap, no distance is invented), finish it with the data recorded so far,
 * or delete it after a confirmation.
 */
function RecoveryItem({ header }: { header: RunSessionHeader }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const errorText = useTrackerErrorText();
  const modeLabel = useModeLabel();
  const [busy, setBusy] = useState<Busy>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const summary = header.summary;
  // "—" with its reason when nothing measured the distance (not a measured 0 m)
  const shown = summary ? shownRunDistance(summary, header.config.mode) : null;
  const startedAt = summary?.startedAt ?? header.createdAt;
  const date = new Date(startedAt);
  const when = t("running.recovery.started", {
    date: date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", numberingSystem: "latn" }),
    time: date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", numberingSystem: "latn" }),
  });

  const fail = (reason: unknown) => {
    setMessage(errorText(reason));
    setBusy(null);
  };

  const resume = () => {
    if (busy) return;
    setBusy("resume");
    setMessage(null);
    startWithMotionPermission(header.config.settings.countSteps, (motionPermission) =>
      getRunTracker().restore(header.id, { motionPermission }),
    ).catch(fail);
  };

  const finish = () => {
    if (busy) return;
    setBusy("finish");
    setMessage(null);
    getRunTracker()
      .finishRecovered(header.id)
      .then(() => getRunRepository().getSession(header.id))
      .then((stored) => {
        // The card is part of the /running page: its summary opens in place, also offline
        if (stored?.status === "finished") showOnRunningPage(runDetailHref(locale, header.id, true), "push");
        else {
          // Nothing had been recorded (no start stored): the tracker removed the empty run
          setMessage(t("running.recovery.nothing_recorded"));
          setBusy(null);
          void refreshRecovery();
        }
      })
      .catch(fail);
  };

  const remove = () => {
    if (busy) return;
    setBusy("delete");
    setMessage(null);
    getRunTracker()
      .discard(header.id)
      .then(() => {
        setBusy(null);
        return refreshRecovery();
      })
      .catch(fail);
  };

  return (
    <article className="overflow-hidden rounded-3xl border-2 border-amber-500/60 bg-white shadow-lg dark:bg-slate-800/60">
      <div className="flex items-start gap-3 bg-amber-500/10 p-4">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-amber-500 text-amber-950">
          <AlertTriangle aria-hidden className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-black text-slate-900 dark:text-white">{t("running.recovery.title")}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {modeLabel(header.config.mode)} · {when}
            {header.ownerId === null && ` · ${t("running.recovery.guest")}`}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 divide-x divide-slate-200 border-y border-slate-200 text-center dark:divide-slate-700 dark:border-slate-700 rtl:divide-x-reverse">
        <div className="p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("running.metrics.distance")}</p>
          <p className="font-mono text-2xl font-black tabular-nums text-slate-900 dark:text-white" dir="ltr">
            {formatDistance(shown?.meters, locale)}
          </p>
          {shown?.unmeasured && (
            <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
              {shown.unmeasured === "treadmill" ? t("running.recovery.distance_treadmill") : t("running.recovery.distance_no_gps")}
            </p>
          )}
        </div>
        <div className="p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("running.metrics.duration")}</p>
          <p className="font-mono text-2xl font-black tabular-nums text-slate-900 dark:text-white" dir="ltr">
            {formatDuration(summary?.activeMs)}
          </p>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t("running.recovery.explain")}</p>

        <button className={primaryButtonClass} disabled={busy !== null} onClick={resume} type="button">
          {busy === "resume" ? <Loader2 aria-hidden className="h-6 w-6 animate-spin" /> : <Play aria-hidden className="h-6 w-6 fill-current" />}
          {t("running.recovery.resume")}
        </button>
        <button className={cn(secondaryButtonClass, "w-full")} disabled={busy !== null} onClick={finish} type="button">
          {busy === "finish" ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <Flag aria-hidden className="h-5 w-5" />}
          {t("running.recovery.finish")}
        </button>

        {confirmDelete ? (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3 dark:border-rose-500/40 dark:bg-rose-500/10" role="alertdialog">
            <p className="text-sm font-semibold text-rose-900 dark:text-rose-100">{t("running.recovery.delete_confirm")}</p>
            <div className="mt-3 flex gap-2">
              <button className={cn(secondaryButtonClass, "flex-1")} disabled={busy !== null} onClick={() => setConfirmDelete(false)} type="button">
                {t("running.recovery.cancel")}
              </button>
              <button
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 font-bold text-white disabled:opacity-60"
                disabled={busy !== null}
                onClick={remove}
                type="button"
              >
                {busy === "delete" ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <Trash2 aria-hidden className="h-5 w-5" />}
                {t("running.recovery.delete")}
              </button>
            </div>
          </div>
        ) : (
          <button
            className="flex min-h-12 w-full items-center justify-center gap-2 text-sm font-semibold text-rose-600 dark:text-rose-400"
            disabled={busy !== null}
            onClick={() => setConfirmDelete(true)}
            type="button"
          >
            <Trash2 aria-hidden className="h-4 w-4" />
            {t("running.recovery.delete")}
          </button>
        )}

        {message && (
          <p className="text-center text-sm font-semibold text-rose-600 dark:text-rose-400" role="alert">
            {message}
          </p>
        )}
      </div>
    </article>
  );
}

export function RecoveryCard({ runs }: { runs: readonly RunSessionHeader[] }) {
  return (
    <div className="space-y-4">
      {runs.map((header) => (
        <RecoveryItem header={header} key={header.id} />
      ))}
    </div>
  );
}
