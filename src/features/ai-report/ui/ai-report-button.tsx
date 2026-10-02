"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Flag, LoaderCircle } from "lucide-react";
import { useI18n } from "locales/client";

import { AI_REPORT_LIMITS } from "../model/ai-report";
import { markReported, sendAiReport, wasReported } from "./send-ai-report";

import type { FormEvent } from "react";
import type { AiReportSource } from "../model/ai-report";

import { cn } from "@/shared/lib/utils";

/** "closed": the discreet button; "open" and "sending": the inline confirm; "sent": just reported; "reported": earlier in this visit. */
type Phase = "closed" | "open" | "sending" | "sent" | "reported";

/** The colours of each feature: the gold of the AI coach, the green of the Chef IA. */
const TONES: Record<AiReportSource, { focus: string; panel: string; field: string; send: string }> = {
  coach: {
    focus: "focus-visible:outline-amber-500",
    panel: "border-amber-200 bg-amber-50/70 dark:border-amber-400/20 dark:bg-white/5",
    field: "focus:border-amber-500",
    send: "from-[#f59e0b] to-[#fbbf24] text-amber-950 shadow-amber-500/25",
  },
  chef: {
    focus: "focus-visible:outline-emerald-500",
    panel: "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/40",
    field: "focus:border-emerald-500",
    send: "from-emerald-500 to-teal-400 text-emerald-950 shadow-emerald-500/25",
  },
};

const isTouchScreen = () => typeof window !== "undefined" && window.matchMedia("(hover: none) and (pointer: coarse)").matches;

interface AiReportButtonProps {
  /** The namespace holding the "report" texts of the feature (same keys in both) */
  namespace: "ai_coach" | "fridge";
  source: AiReportSource;
  /** Accessible name of the button, starting with its visible word: what is reported ("Report this answer…") */
  label: string;
  /** What the member saw (for a saved coach answer, the server reads its own copy) */
  excerpt: string;
  messageId?: string;
  /** The item, for the "already reported" state */
  reportKey: string;
  className?: string;
}

/**
 * "Report" on an AI result (Google Play policy on AI-generated content): a discreet button that opens an inline confirm
 * with an optional reason. The report is e-mailed to the SahaFit team (POST /api/ai/report).
 */
export function AiReportButton({ namespace, source, label, excerpt, messageId, reportKey, className }: AiReportButtonProps) {
  const t = useI18n();
  const [phase, setPhase] = useState<Phase>(() => (wasReported(reportKey) ? "reported" : "closed"));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<"failed" | "too_many" | null>(null);
  const panelId = useId();
  const introId = useId();
  const fieldId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const tone = TONES[source];

  // Set by the button: the confirm just opened (not when it comes back after a failed send)
  const justOpenedRef = useRef(false);

  useEffect(() => {
    // The thanks are read out once the confirm is gone
    if (phase === "sent") statusRef.current?.focus();
    if (phase !== "open" || !justOpenedRef.current) return;
    justOpenedRef.current = false;
    // On a phone, the confirm itself: the reason is optional, the keyboard stays closed until the field is tapped
    if (isTouchScreen()) formRef.current?.focus({ preventScroll: true });
    else fieldRef.current?.focus({ preventScroll: true });
    // Its scroll margin keeps it clear of the chat composer and the bottom navigation
    formRef.current?.scrollIntoView({ block: "nearest" });
  }, [phase]);

  const open = phase === "open" || phase === "sending";
  const sending = phase === "sending";

  const close = () => {
    setPhase("closed");
    setError(null);
    triggerRef.current?.focus();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setPhase("sending");
    setError(null);
    const outcome = await sendAiReport({ source, messageId, excerpt, reason });
    if (outcome === "sent") {
      markReported(reportKey);
      setPhase("sent");
      return;
    }
    setError(outcome);
    setPhase("open");
  };

  if (phase === "sent" || phase === "reported") {
    return (
      <p
        className={cn("inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-slate-500 outline-none dark:text-slate-400", className)}
        ref={statusRef}
        role="status"
        tabIndex={-1}
      >
        <Check aria-hidden className="h-4 w-4 flex-none text-emerald-600 dark:text-emerald-400" />
        <span className="min-w-0">{phase === "sent" ? t(`${namespace}.report.done`) : t(`${namespace}.report.already`)}</span>
      </p>
    );
  }

  return (
    <div className={cn("flex w-full min-w-0 flex-col items-start gap-1", className)}>
      <button
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        aria-label={label}
        className={cn(
          "inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-60 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100",
          tone.focus,
        )}
        disabled={sending}
        onClick={() => {
          if (open) return close();
          justOpenedRef.current = true;
          setPhase("open");
        }}
        ref={triggerRef}
        type="button"
      >
        <Flag aria-hidden className="h-3.5 w-3.5 flex-none" />
        {t(`${namespace}.report.action`)}
      </button>

      {open && (
        <form
          aria-busy={sending}
          aria-labelledby={introId}
          className={cn("w-full max-w-sm scroll-mb-40 rounded-2xl border p-3 outline-none motion-safe:animate-in motion-safe:fade-in-0", tone.panel)}
          id={panelId}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !sending) {
              event.stopPropagation();
              close();
            }
          }}
          onSubmit={(event) => void submit(event)}
          ref={formRef}
          tabIndex={-1}
        >
          <p className="text-sm leading-snug text-slate-700 dark:text-slate-200" id={introId}>
            {t(`${namespace}.report.intro`)}
          </p>
          <label className="mt-3 block text-xs font-bold text-slate-700 dark:text-slate-200" htmlFor={fieldId}>
            {t(`${namespace}.report.reason_label`)}
          </label>
          <textarea
            className={cn(
              "mt-1 block min-h-20 w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-70 dark:border-white/15 dark:bg-slate-900/60 dark:text-white",
              tone.field,
            )}
            dir="auto"
            disabled={sending}
            id={fieldId}
            maxLength={AI_REPORT_LIMITS.reasonMax}
            onChange={(event) => setReason(event.target.value)}
            placeholder={t(`${namespace}.report.reason_placeholder`)}
            ref={fieldRef}
            rows={2}
            value={reason}
          />
          <p aria-hidden className="mt-1 text-end text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {t(`${namespace}.report.counter`, { count: reason.length, max: AI_REPORT_LIMITS.reasonMax })}
          </p>
          {error && (
            <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300" role="alert">
              {t(`${namespace}.report.${error}`)}
            </p>
          )}
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button
              className={cn(
                "inline-flex min-h-11 items-center justify-center rounded-full border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 transition hover:border-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 dark:border-white/15 dark:bg-white/5 dark:text-slate-100",
                tone.focus,
              )}
              disabled={sending}
              onClick={close}
              type="button"
            >
              {t(`${namespace}.report.cancel`)}
            </button>
            <button
              className={cn(
                "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gradient-to-r px-4 text-sm font-black shadow-md transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.98] disabled:cursor-wait disabled:opacity-70 rtl:bg-gradient-to-l",
                tone.send,
                tone.focus,
              )}
              disabled={sending}
              type="submit"
            >
              {sending && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
              {sending ? t(`${namespace}.report.sending`) : t(`${namespace}.report.send`)}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
