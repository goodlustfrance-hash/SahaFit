"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Check, Flag, LoaderCircle } from "lucide-react";
import { useI18n } from "locales/client";

import { blockCoachAction, reportCoachProgramAction } from "../model/coach-moderation.action";

import type { FormEvent } from "react";

import { cn } from "@/shared/lib/utils";

/** Characters of the reason (COACH_REPORT_REASON_MAX on the server). */
const REASON_MAX = 500;

type Panel = "closed" | "report" | "block";
type Outcome = "reported" | "blocked" | null;

const linkButton =
  "inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 " +
  "hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 " +
  "disabled:opacity-60 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100";
const panelClass = "mt-1 w-full max-w-md rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/5";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 " +
  "transition hover:border-slate-400 disabled:opacity-60 dark:border-white/15 dark:bg-white/5 dark:text-slate-100";

interface CoachModerationProps {
  coachId: string;
  coachName: string;
  programId: string;
  /** The member blocked this coach already: only the report is offered. */
  blocked?: boolean;
  onBlocked?: () => void;
  className?: string;
}

/**
 * On a coach's program or invitation (Google Play policy on user-generated content): the member reports the program to
 * the SahaFit team, with an optional reason, or blocks the coach after a confirm saying what it does (coach-blocks.ts).
 */
export function CoachModeration({ coachId, coachName, programId, blocked = false, onBlocked, className }: CoachModerationProps) {
  const t = useI18n();
  const router = useRouter();
  const [panel, setPanel] = useState<Panel>("closed");
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reportPanelId = useId();
  const blockPanelId = useId();
  const fieldId = useId();

  const toggle = (next: Panel) => {
    setError(null);
    setPanel((current) => (current === next ? "closed" : next));
  };

  const report = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const response = await reportCoachProgramAction({ programId, reason: reason.trim() || undefined }).catch(() => null);
    setBusy(false);
    if (response?.data) {
      setOutcome("reported");
      setPanel("closed");
      return;
    }
    setError(response?.serverError === "RATE_LIMITED" ? t("coach_tools.report_too_many") : t("coach_tools.report_failed"));
  };

  const block = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const response = await blockCoachAction({ coachId }).catch(() => null);
    setBusy(false);
    if (!response?.data) {
      setError(t("coach_tools.block_failed"));
      return;
    }
    setOutcome("blocked");
    setPanel("closed");
    onBlocked?.();
    router.refresh();
  };

  return (
    <div className={cn("flex w-full min-w-0 flex-col items-start", className)}>
      {outcome && (
        <p className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300" role="status">
          <Check aria-hidden className="h-4 w-4 flex-none text-emerald-600 dark:text-emerald-400" />
          {outcome === "reported" ? t("coach_tools.report_done") : t("coach_tools.block_done", { name: coachName })}
        </p>
      )}

      <div className="flex flex-wrap gap-1">
        {outcome !== "reported" && (
          <button
            aria-controls={panel === "report" ? reportPanelId : undefined}
            aria-expanded={panel === "report"}
            className={linkButton}
            disabled={busy}
            onClick={() => toggle("report")}
            type="button"
          >
            <Flag aria-hidden className="h-3.5 w-3.5 flex-none" />
            {t("coach_tools.report_action")}
          </button>
        )}
        {!blocked && outcome !== "blocked" && (
          <button
            aria-controls={panel === "block" ? blockPanelId : undefined}
            aria-expanded={panel === "block"}
            className={linkButton}
            disabled={busy}
            onClick={() => toggle("block")}
            type="button"
          >
            <Ban aria-hidden className="h-3.5 w-3.5 flex-none" />
            {t("coach_tools.block_action", { name: coachName })}
          </button>
        )}
      </div>

      {panel === "report" && (
        <form aria-busy={busy} className={panelClass} id={reportPanelId} onSubmit={(event) => void report(event)}>
          <p className="text-sm leading-snug text-slate-700 dark:text-slate-200">{t("coach_tools.report_intro")}</p>
          <label className="mt-3 block text-xs font-bold text-slate-700 dark:text-slate-200" htmlFor={fieldId}>
            {t("coach_tools.report_reason_label")}
          </label>
          <textarea
            className="mt-1 block min-h-20 w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none disabled:opacity-70 dark:border-white/15 dark:bg-slate-900/60 dark:text-white"
            dir="auto"
            disabled={busy}
            id={fieldId}
            maxLength={REASON_MAX}
            onChange={(event) => setReason(event.target.value)}
            placeholder={t("coach_tools.report_reason_placeholder")}
            rows={2}
            value={reason}
          />
          {error && (
            <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300" role="alert">
              {error}
            </p>
          )}
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button className={secondaryButton} disabled={busy} onClick={() => toggle("report")} type="button">
              {t("coach_tools.moderation_cancel")}
            </button>
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-4 text-sm font-black text-amber-950 shadow-md transition active:scale-[0.98] disabled:cursor-wait disabled:opacity-70 rtl:bg-gradient-to-l"
              disabled={busy}
              type="submit"
            >
              {busy && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
              {t("coach_tools.report_send")}
            </button>
          </div>
        </form>
      )}

      {panel === "block" && (
        <div aria-busy={busy} className={panelClass} id={blockPanelId}>
          <p className="text-sm leading-snug text-slate-700 dark:text-slate-200">{t("coach_tools.block_confirm", { name: coachName })}</p>
          {error && (
            <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300" role="alert">
              {error}
            </p>
          )}
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button className={secondaryButton} disabled={busy} onClick={() => toggle("block")} type="button">
              {t("coach_tools.moderation_cancel")}
            </button>
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-red-600 px-4 text-sm font-black text-white shadow-md transition hover:bg-red-700 active:scale-[0.98] disabled:cursor-wait disabled:opacity-70"
              disabled={busy}
              onClick={() => void block()}
              type="button"
            >
              {busy && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
              {t("coach_tools.block_confirm_yes")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
