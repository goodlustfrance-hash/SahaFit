"use client";

import { useState } from "react";
import { LoaderCircle, TriangleAlert } from "lucide-react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  /** Resolves when done (the dialog then closes); a rejection keeps it open and shows `errorText`. */
  onConfirm(): Promise<void> | void;
  errorText?: string;
}

/** Confirmation for destructive actions. The dialog stays open (buttons disabled) until the action has finished. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const { open, onOpenChange, title, description, confirmLabel, cancelLabel, onConfirm, errorText } = props;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog
      onOpenChange={(next) => {
        if (busy) return;
        if (!next) setFailed(false);
        onOpenChange(next);
      }}
      open={open}
    >
      <AlertDialogContent className="max-w-md rounded-2xl border-slate-200 bg-white text-start dark:border-slate-700 dark:bg-slate-900">
        <AlertDialogHeader className="text-start sm:text-start">
          <AlertDialogTitle className="flex items-center gap-3 text-lg font-bold text-slate-900 dark:text-white">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-red-100 dark:bg-red-500/15">
              <TriangleAlert aria-hidden className="h-5 w-5 text-red-600 dark:text-red-400" />
            </span>
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {failed && errorText ? (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300" role="alert">
            {errorText}
          </p>
        ) : null}
        <AlertDialogFooter className="gap-2 sm:gap-2 sm:space-x-0">
          <AlertDialogCancel className="mt-0 min-h-12 rounded-xl text-sm sm:mt-0" disabled={busy}>
            {cancelLabel}
          </AlertDialogCancel>
          <button
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-bold text-white transition hover:bg-red-500 disabled:opacity-60"
            disabled={busy}
            onClick={confirm}
            type="button"
          >
            {busy ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : null}
            {confirmLabel}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
