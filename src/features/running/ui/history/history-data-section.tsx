"use client";

import { useState } from "react";
import { Braces, Link2, LoaderCircle, Trash2 } from "lucide-react";
import { useI18n } from "locales/client";

import { ConfirmDialog } from "../summary/confirm-dialog";
import { deleteAllFeedback } from "./delete-all-feedback";
import { secondaryButtonClass, sectionClass } from "../styles";

import { cn } from "@/shared/lib/utils";

type Feedback = { tone: "ok" | "warn" | "error"; text: string } | null;

const TONES = {
  ok: "text-emerald-700 dark:text-emerald-400",
  warn: "text-amber-700 dark:text-amber-300",
  error: "text-red-600 dark:text-red-400",
} as const;

function FeedbackLine({ feedback }: { feedback: Feedback }) {
  return (
    <p aria-live="polite" className="mt-3 min-h-5 text-sm">
      {feedback ? <span className={TONES[feedback.tone]}>{feedback.text}</span> : null}
    </p>
  );
}

/** Guest runs of this device (recorded while signed out) that the signed-in runner can attach to the account. */
export function AttachGuestRunsCard({ count, onAttach }: { count: number; onAttach(): Promise<void> }) {
  const t = useI18n();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const attach = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await onAttach();
      setFeedback({ tone: "ok", text: t("running_history.data.attach_done") });
    } catch {
      setFeedback({ tone: "error", text: t("running_history.data.attach_error") });
    } finally {
      setBusy(false);
    }
  };

  if (count <= 0 && !feedback) return null;
  return (
    <section className="rounded-2xl border-2 border-amber-500/50 bg-amber-500/10 p-4">
      {count > 0 ? (
        <>
          <h2 className="font-bold text-slate-900 dark:text-white">{t("running_history.data.attach_title")}</h2>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{t("running_history.data.attach_text", { count })}</p>
          <button
            className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-5 font-bold text-amber-950 shadow-md shadow-amber-500/20 transition active:scale-[0.99] disabled:opacity-60"
            disabled={busy}
            onClick={attach}
            type="button"
          >
            {busy ? <LoaderCircle aria-hidden className="h-5 w-5 animate-spin" /> : <Link2 aria-hidden className="h-5 w-5" />}
            {t("running_history.data.attach_button")}
          </button>
        </>
      ) : null}
      <FeedbackLine feedback={feedback} />
    </section>
  );
}

interface HistoryDataSectionProps {
  /**
   * Downloads the JSON export; `deviceOnly`: signed in but the account part could not be included; `accountMismatch`:
   * because the browser session is another account.
   */
  onExportAll(): Promise<{ name: string; deviceOnly: boolean; accountMismatch?: boolean }>;
  /**
   * `serverFailed`: the copies of the account could not be deleted now; `accountMismatch`: the browser session is another
   * account, nothing was deleted; `skipped`: runs being recorded, kept.
   */
  onDeleteAll(): Promise<{ serverFailed: boolean; accountMismatch?: boolean; skipped: number }>;
  /** Signed out: only the runs made without an account on this device are concerned (changes the texts). */
  localOnly: boolean;
  hasRuns: boolean;
}

/** Export all (JSON) and delete all (two confirmations). */
export function HistoryDataSection({ onExportAll, onDeleteAll, localOnly, hasRuns }: HistoryDataSectionProps) {
  const t = useI18n();
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [firstConfirm, setFirstConfirm] = useState(false);
  const [finalConfirm, setFinalConfirm] = useState(false);

  const exportAll = async () => {
    setExporting(true);
    setFeedback(null);
    try {
      const { name, deviceOnly, accountMismatch } = await onExportAll();
      if (accountMismatch) setFeedback({ tone: "warn", text: t("running_history.data.export_account_mismatch", { name }) });
      else if (deviceOnly) setFeedback({ tone: "warn", text: t("running_history.data.export_device_only", { name }) });
      else setFeedback({ tone: "ok", text: t("running_history.data.export_done", { name }) });
    } catch {
      setFeedback({ tone: "error", text: t("running_history.data.export_error") });
    } finally {
      setExporting(false);
    }
  };

  const deleteAll = async () => {
    const { tone, message, skipped } = deleteAllFeedback(await onDeleteAll(), localOnly);
    const texts = [t(`running_history.data.${message}`)];
    if (skipped > 0) texts.push(t("running_history.data.delete_all_skipped", { count: skipped }));
    setFeedback({ tone, text: texts.join(" ") });
  };

  return (
    <section aria-labelledby="run-data-title" className={sectionClass}>
      <h2 className="mb-3 text-lg font-bold text-slate-900 dark:text-white" id="run-data-title">
        {t("running_history.data.title")}
      </h2>

      <div className="grid gap-2 sm:grid-cols-2">
        <button className={cn(secondaryButtonClass, "justify-start text-start")} disabled={exporting || !hasRuns} onClick={exportAll} type="button">
          {exporting ? (
            <LoaderCircle aria-hidden className="h-5 w-5 flex-none animate-spin text-amber-500" />
          ) : (
            <Braces aria-hidden className="h-5 w-5 flex-none text-amber-500" />
          )}
          <span className="flex flex-col">
            <span>{t("running_history.data.export_all")}</span>
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{t("running_history.data.export_hint")}</span>
          </span>
        </button>
        <button
          className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-red-300 px-4 font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-500/40 dark:text-red-400 dark:hover:bg-red-500/10"
          disabled={exporting || !hasRuns}
          onClick={() => setFirstConfirm(true)}
          type="button"
        >
          <Trash2 aria-hidden className="h-4 w-4" />
          {t("running_history.data.delete_all")}
        </button>
      </div>

      <FeedbackLine feedback={feedback} />

      <ConfirmDialog
        cancelLabel={t("running_history.delete.cancel")}
        confirmLabel={t("running_history.data.delete_all_continue")}
        description={localOnly ? t("running_history.data.delete_all_text_local") : t("running_history.data.delete_all_text")}
        onConfirm={() => setFinalConfirm(true)}
        onOpenChange={setFirstConfirm}
        open={firstConfirm}
        title={t("running_history.data.delete_all_title")}
      />
      <ConfirmDialog
        cancelLabel={t("running_history.delete.cancel")}
        confirmLabel={t("running_history.data.delete_all_confirm")}
        description={t("running_history.data.delete_all_final_text")}
        errorText={t("running_history.data.delete_all_error")}
        onConfirm={deleteAll}
        onOpenChange={setFinalConfirm}
        open={finalConfirm}
        title={t("running_history.data.delete_all_final_title")}
      />
    </section>
  );
}
