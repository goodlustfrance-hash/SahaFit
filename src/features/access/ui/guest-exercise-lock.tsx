"use client";

import { Lock } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { GUEST_EXERCISE_LIMIT, membersSignUpHref } from "@/shared/constants/access";
import { Link } from "@/components/ui/link";

/**
 * Below the first exercises of a visitor's custom workout: how many more are locked, and the way to unlock them
 * (sign-up brings them back to the workout).
 */
export function GuestExerciseLock({ hiddenCount }: { hiddenCount: number }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const back = `/${locale}/workout`;

  return (
    <section
      aria-labelledby="guest-lock-title"
      className="relative overflow-hidden rounded-b-lg border border-t-0 border-amber-400/40 bg-gradient-to-br from-[#1c1917] via-[#292524] to-[#451a03] p-5 text-white rtl:bg-gradient-to-bl"
    >
      <div aria-hidden className="pointer-events-none absolute -end-10 -top-12 h-40 w-40 rounded-full bg-amber-500/25 blur-3xl" />
      <div className="relative flex items-start gap-3">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-amber-400 text-amber-950">
          <Lock aria-hidden className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-black leading-tight" id="guest-lock-title">
              {t("access.guest_lock_title")}
            </h3>
            {hiddenCount > 0 && (
              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-xs font-bold text-amber-200 ring-1 ring-amber-400/40" dir="ltr">
                +{hiddenCount}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm leading-relaxed text-white/85">{t("access.guest_lock_text", { limit: GUEST_EXERCISE_LIMIT })}</p>
        </div>
      </div>
      <div className="relative mt-4 flex flex-col gap-2 sm:flex-row">
        <Link
          className="flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 font-black text-amber-950 !no-underline shadow-lg shadow-amber-500/25 rtl:bg-gradient-to-l"
          href={membersSignUpHref(locale, back)}
        >
          {t("access.guest_lock_cta")}
        </Link>
        <Link
          className="flex min-h-12 flex-1 items-center justify-center rounded-2xl border border-white/30 px-4 font-semibold text-white !no-underline hover:border-amber-300"
          href={`/${locale}/auth/signin?${new URLSearchParams({ redirect: back })}`}
        >
          {t("access.guest_lock_signin")}
        </Link>
      </div>
    </section>
  );
}
