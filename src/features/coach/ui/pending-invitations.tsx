"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "locales/client";

import { cancelProgramInvitationAction } from "../model/cancel-program-invitation.action";

export interface CoachPendingInvitation {
  id: string;
  email: string;
  programTitle: string;
}

/** The coach's invitations not answered yet, each one withdrawable (it frees its seat). */
export function PendingInvitations({ invitations }: { invitations: CoachPendingInvitation[] }) {
  const t = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const cancel = async (id: string) => {
    setBusy(id);
    setFailed(false);
    const response = await cancelProgramInvitationAction({ invitationId: id }).catch(() => null);
    setBusy(null);
    if (!response?.data) return setFailed(true);
    router.refresh();
  };

  return (
    <div className="rounded-2xl border border-amber-300/60 bg-amber-50 p-4 dark:border-amber-700/40 dark:bg-amber-900/10">
      <h4 className="text-base font-bold text-slate-900 dark:text-white">{t("coach_tools.pending_title")}</h4>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("coach_tools.pending_hint")}</p>
      {failed && (
        <p className="mt-2 text-sm font-semibold text-red-600 dark:text-red-400" role="alert">
          {t("coach_tools.pending_error")}
        </p>
      )}
      <ul className="mt-3 space-y-2">
        {invitations.map((invitation) => (
          <li className="flex items-center gap-3 rounded-lg bg-white/70 p-3 text-sm dark:bg-white/5" key={invitation.id}>
            <span className="min-w-0 flex-1">
              <span className="block break-all font-semibold text-slate-900 dark:text-white">{invitation.email}</span>
              <span className="block text-xs text-slate-500">{invitation.programTitle}</span>
            </span>
            <button
              aria-label={t("coach_tools.pending_cancel_label", { email: invitation.email, title: invitation.programTitle })}
              className="inline-flex min-h-10 flex-none items-center rounded-full border border-slate-300 px-4 text-sm font-bold text-slate-800 transition hover:border-red-400 hover:text-red-700 disabled:opacity-60 dark:border-white/15 dark:text-slate-100"
              disabled={busy !== null}
              onClick={() => cancel(invitation.id)}
              type="button"
            >
              {t("coach_tools.pending_cancel")}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
