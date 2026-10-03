"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "locales/client";

import { unblockCoachAction } from "../model/coach-moderation.action";

/** Unblocks a coach from the member's profile: the coach may send them programs again. */
export function UnblockCoachButton({ coachId, coachName }: { coachId: string; coachName: string }) {
  const t = useI18n();
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "sending" | "done" | "error">("idle");

  if (phase === "done") {
    return (
      <span className="text-sm font-medium text-emerald-700 dark:text-emerald-300" role="status">
        {t("coach_tools.unblock_done", { name: coachName })}
      </span>
    );
  }

  return (
    <span className="flex flex-wrap items-center gap-2">
      {phase === "error" && (
        <span className="text-xs font-semibold text-red-600" role="alert">
          {t("coach_tools.invitation_error")}
        </span>
      )}
      <button
        aria-label={t("coach_tools.unblock_label", { name: coachName })}
        className="inline-flex min-h-10 items-center rounded-full border border-slate-300 px-4 text-sm font-bold text-slate-800 transition hover:border-slate-400 disabled:opacity-60 dark:border-white/15 dark:text-slate-100"
        disabled={phase === "sending"}
        onClick={async () => {
          setPhase("sending");
          const response = await unblockCoachAction({ coachId }).catch(() => null);
          if (!response?.data) return setPhase("error");
          setPhase("done");
          router.refresh();
        }}
        type="button"
      >
        {t("coach_tools.unblock")}
      </button>
    </span>
  );
}
