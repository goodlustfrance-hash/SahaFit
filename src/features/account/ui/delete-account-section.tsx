"use client";

import { useState } from "react";
import { LoaderCircle, Trash2, X } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { deleteMyAccountAction } from "../actions/delete-my-account.action";

import type { SubscriptionNotice } from "../model/subscription-notice";
import type { DeleteAccountError } from "../actions/delete-my-account.action";

import { authClient } from "@/features/auth/lib/auth-client";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

interface DeleteAccountSectionProps {
  email: string;
  /** The subscription in force and where it is cancelled (subscriptionNotice), null without one. */
  subscription: SubscriptionNotice | null;
  /** Shown in the iPhone app: the website is not named there (App Store guideline 3.1.1). The Android app is not. */
  inApp: boolean;
}

/**
 * "Supprimer mon compte" at the bottom of the profile (required by the App Store): the member confirms by typing their
 * email address, then everything linked to the account is deleted and they are signed out.
 */
export function DeleteAccountSection({ email, subscription, inApp }: DeleteAccountSectionProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = typed.trim().toLowerCase() === email.toLowerCase();

  const errorText = (code: string | undefined) => {
    const known: Record<DeleteAccountError, string> = {
      EMAIL_MISMATCH: t("account.delete.error_email"),
      ADMIN: t("account.delete.error_admin"),
      BILLING: t("account.delete.error_billing"),
      FAILED: t("account.delete.error"),
    };
    return (code && known[code as DeleteAccountError]) || t("account.delete.error");
  };

  const confirm = async () => {
    setBusy(true);
    setError(null);
    const result = await deleteMyAccountAction({ confirmEmail: typed }).catch(() => undefined);
    if (result?.data?.ok) {
      await authClient.signOut().catch(() => undefined);
      window.location.assign(`/${locale}`);
      return;
    }
    setError(errorText(result?.serverError));
    setBusy(false);
  };

  const close = () => {
    if (busy) return;
    setOpen(false);
    setTyped("");
    setError(null);
  };

  return (
    <section className="mt-10 rounded-3xl border border-red-300/60 p-4 dark:border-red-500/30">
      <h2 className="text-base font-black text-slate-900 dark:text-white">{t("account.delete.title")}</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t("account.delete.hint")}</p>
      <button
        className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-2xl border border-red-400/70 px-4 text-sm font-bold text-red-700 transition hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-500/10"
        onClick={() => setOpen(true)}
        type="button"
      >
        <Trash2 aria-hidden className="h-4 w-4" />
        {t("account.delete.button")}
      </button>

      <Dialog onOpenChange={(next) => !next && close()} open={open}>
        <DialogContent className="max-w-md rounded-3xl bg-white p-5 dark:bg-[#1a1714] [&>button:last-child]:hidden">
          <div className="flex items-start justify-between gap-3">
            <DialogTitle className="text-xl font-black">{t("account.delete.dialog_title")}</DialogTitle>
            <button
              aria-label={t("account.delete.cancel")}
              className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
              onClick={close}
              type="button"
            >
              <X aria-hidden className="h-5 w-5" />
            </button>
          </div>
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">{t("account.delete.what")}</p>
          {subscription?.kind === "web" && (
            <p className="text-sm text-slate-700 dark:text-slate-200">
              {t(inApp ? "account.delete.web_subscription_app" : "account.delete.web_subscription")}
            </p>
          )}
          {subscription?.kind === "store" && (
            <p className="rounded-2xl bg-amber-50 p-3 text-sm font-semibold text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">
              {t("account.delete.store_subscription", { store: subscription.store })}{" "}
              <a className="underline" href={subscription.manageUrl} rel="noopener noreferrer" target="_blank">
                {t("account.delete.store_manage", { store: subscription.store })}
              </a>
            </p>
          )}
          {subscription?.kind === "other_store" && (
            <p className="rounded-2xl bg-amber-50 p-3 text-sm font-semibold text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">
              {t("account.delete.store_subscription_other")}
            </p>
          )}
          {subscription?.kind === "unnamed_store" && (
            <p className="rounded-2xl bg-amber-50 p-3 text-sm font-semibold text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">
              {t("account.delete.store_subscription_elsewhere")}
            </p>
          )}
          <label className="flex flex-col gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            <span className="break-all">{t("account.delete.confirm_label", { email })}</span>
            <input
              autoCapitalize="none"
              autoComplete="off"
              className="input input-bordered w-full"
              disabled={busy}
              inputMode="email"
              onChange={(event) => setTyped(event.target.value)}
              type="email"
              value={typed}
            />
          </label>
          {error && (
            <p className="text-sm font-semibold text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button className="btn btn-ghost min-h-11" disabled={busy} onClick={close} type="button">
              {t("account.delete.cancel")}
            </button>
            <button className="btn min-h-11 border-0 bg-red-600 text-white hover:bg-red-700" disabled={!matches || busy} onClick={confirm} type="button">
              {busy ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <Trash2 aria-hidden className="h-4 w-4" />}
              {busy ? t("account.delete.deleting") : t("account.delete.confirm")}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
