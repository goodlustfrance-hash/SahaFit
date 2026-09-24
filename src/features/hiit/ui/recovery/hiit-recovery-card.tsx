"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, Flag, Play, Trash2 } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { primaryButtonClass, secondaryButtonClass } from "../styles";
import { useFormatLabel } from "../labels";
import { getHiitController } from "../../service/hiit-controller";
import { summarizeRun } from "../../model/summary";
import { formatClock } from "../../model/format";

import type { CompiledPlan, HiitRun } from "../../model/types";

import { cn } from "@/shared/lib/utils";

/**
 * A session found paused after a reload or a killed page (restore() stopped it at its last heartbeat: the time after it is
 * not counted). Nothing is decided without the user: resume where it stopped, finish it and save what was done, or
 * discard it after a confirmation. The resume tap also unlocks the sound and the wake lock again.
 */
export function HiitRecoveryCard({ run, plan }: { run: HiitRun; plan: CompiledPlan }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const formatLabel = useFormatLabel();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const confirmTextId = useId();
  const confirmText = useRef<HTMLParagraphElement>(null);
  const discardButton = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  // The confirmation replaces the "discard" button that had the focus: the focus moves to its question, and back to that
  // button when "cancel" closes it (only if the focus was lost with the closed confirmation)
  useEffect(() => {
    if (confirmDiscard) confirmText.current?.focus();
    else if (wasConfirming.current && (document.activeElement === null || document.activeElement === document.body)) discardButton.current?.focus();
    wasConfirming.current = confirmDiscard;
  }, [confirmDiscard]);

  // A paused run does not move: its summary at the pause is what "finish" would save
  const summary = summarizeRun(run, plan, run.lastAliveAt);
  const dateTime = (ms: number) => {
    const date = new Date(ms);
    return {
      date: date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", numberingSystem: "latn" }),
      time: date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", numberingSystem: "latn" }),
    };
  };

  return (
    <article className="overflow-hidden rounded-3xl border-2 border-amber-500/60 bg-white shadow-lg dark:bg-slate-800/60">
      <div className="flex items-start gap-3 bg-amber-500/10 p-4">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-amber-500 text-amber-950">
          <AlertTriangle aria-hidden className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <h1 className="text-lg font-black text-slate-900 dark:text-white">{t("hiit.recovery.title")}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {formatLabel(run.settings.format)} · {t("hiit.recovery.started", dateTime(run.startedAt))}
          </p>
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t("hiit.recovery.interrupted", dateTime(run.lastAliveAt))}</p>
        </div>
      </div>

      <dl className="grid grid-cols-2 divide-x divide-slate-200 border-y border-slate-200 text-center dark:divide-slate-700 dark:border-slate-700 rtl:divide-x-reverse">
        <div className="p-3">
          <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("hiit.recovery.effort")}</dt>
          <dd className="font-mono text-2xl font-black tabular-nums text-slate-900 dark:text-white" dir="ltr">
            {formatClock(summary.effortMs)}
          </dd>
        </div>
        <div className="p-3">
          <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("hiit.recovery.rounds")}</dt>
          <dd className="font-mono text-2xl font-black tabular-nums text-slate-900 dark:text-white" dir="ltr">
            {summary.roundsCompleted} / {summary.roundsPlanned}
          </dd>
        </div>
      </dl>

      <div className="space-y-3 p-4">
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t("hiit.recovery.explain")}</p>

        <button className={primaryButtonClass} onClick={() => getHiitController().resume()} type="button">
          <Play aria-hidden className="h-6 w-6 fill-current" />
          {t("hiit.recovery.resume")}
        </button>
        <button className={cn(secondaryButtonClass, "w-full")} onClick={() => getHiitController().finish()} type="button">
          <Flag aria-hidden className="h-5 w-5" />
          {t("hiit.recovery.finish")}
        </button>

        {confirmDiscard ? (
          <div
            aria-labelledby={confirmTextId}
            className="rounded-2xl border border-rose-300 bg-rose-50 p-3 dark:border-rose-500/40 dark:bg-rose-500/10"
            role="alertdialog"
          >
            <p className="text-sm font-semibold text-rose-900 outline-none dark:text-rose-100" id={confirmTextId} ref={confirmText} tabIndex={-1}>
              {t("hiit.recovery.discard_confirm")}
            </p>
            <div className="mt-3 flex gap-2">
              <button className={cn(secondaryButtonClass, "flex-1")} onClick={() => setConfirmDiscard(false)} type="button">
                {t("hiit.recovery.cancel")}
              </button>
              <button
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 font-bold text-white"
                onClick={() => getHiitController().discard()}
                type="button"
              >
                <Trash2 aria-hidden className="h-5 w-5" />
                {t("hiit.recovery.discard")}
              </button>
            </div>
          </div>
        ) : (
          <button
            className="flex min-h-12 w-full items-center justify-center gap-2 text-sm font-semibold text-rose-600 dark:text-rose-400"
            onClick={() => setConfirmDiscard(true)}
            ref={discardButton}
            type="button"
          >
            <Trash2 aria-hidden className="h-4 w-4" />
            {t("hiit.recovery.discard")}
          </button>
        )}
      </div>
    </article>
  );
}
