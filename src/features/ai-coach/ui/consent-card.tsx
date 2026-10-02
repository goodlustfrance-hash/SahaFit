"use client";

import { LoaderCircle, Send, Sparkles, Stethoscope, Trash2, UserRound, UsersRound } from "lucide-react";
import { useI18n } from "locales/client";

import { CoachAvatar } from "./coach-avatar";

import type { LucideIcon } from "lucide-react";

/**
 * Shown once, before the first message (and once more to members who accepted it before it named the AI provider): what
 * the coach is (an AI, not a doctor), what it reads to personalise its answers, that the messages and this summary go to
 * the AI provider (Anthropic), and that important signals reach the member's coach and the SahaFit team. Accepting is
 * recorded server side.
 */
export function ConsentCard({ onAccept, pending, failed }: { onAccept(): void; pending: boolean; failed: boolean }) {
  const t = useI18n();
  const points: Array<{ icon: LucideIcon; text: string }> = [
    { icon: Sparkles, text: t("ai_coach.consent.what") },
    { icon: Stethoscope, text: t("ai_coach.consent.not_doctor") },
    { icon: UserRound, text: t("ai_coach.consent.data") },
    { icon: Send, text: t("ai_coach.consent.provider") },
    { icon: UsersRound, text: t("ai_coach.consent.signals") },
    { icon: Trash2, text: t("ai_coach.consent.history") },
  ];

  return (
    <section
      aria-labelledby="ai-coach-consent-title"
      className="overflow-hidden rounded-3xl border border-amber-200 bg-white shadow-sm motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95 dark:border-amber-400/20 dark:bg-slate-800/60"
    >
      <div className="relative flex items-center gap-3 overflow-hidden bg-gradient-to-br from-[#0c0a09] via-[#1c1917] to-[#451a03] p-5 text-white rtl:bg-gradient-to-bl">
        <div aria-hidden className="pointer-events-none absolute -end-10 -top-12 h-40 w-40 rounded-full bg-amber-500/30 blur-3xl" />
        <h2 className="relative min-w-0 flex-1 text-xl font-black leading-tight" id="ai-coach-consent-title">
          {t("ai_coach.consent.title")}
        </h2>
        <CoachAvatar className="relative h-20 w-20 drop-shadow-[0_8px_28px_rgba(34,211,238,0.4)] motion-safe:animate-float" size={80} />
      </div>
      <div className="space-y-4 p-5">
        <ul className="space-y-3">
          {points.map(({ icon: Icon, text }) => (
            <li className="flex items-start gap-3" key={text}>
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                <Icon aria-hidden className="h-4 w-4" />
              </span>
              <p className="min-w-0 pt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">{text}</p>
            </li>
          ))}
        </ul>
        {failed && (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300" role="alert">
            {t("ai_coach.consent.failed")}
          </p>
        )}
        <button
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-5 text-base font-black text-amber-950 shadow-lg shadow-amber-500/25 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 active:scale-[0.98] disabled:cursor-wait disabled:opacity-70 rtl:bg-gradient-to-l"
          disabled={pending}
          onClick={onAccept}
          type="button"
        >
          {pending && <LoaderCircle aria-hidden className="h-5 w-5 animate-spin" />}
          {t("ai_coach.consent.accept")}
        </button>
      </div>
    </section>
  );
}
