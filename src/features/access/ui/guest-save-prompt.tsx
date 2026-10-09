"use client";

import { UserPlus } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { membersSignUpHref } from "@/shared/constants/access";
import { Link } from "@/components/ui/link";

/**
 * In place of "Save" on a page open to visitors (guided rounds): saving a session is for members, so a visitor is
 * offered the free account instead, and sign-up or sign-in brings them back to `back`.
 */
export function GuestSavePrompt({ back }: { back: string }) {
  const t = useI18n();
  const locale = useCurrentLocale();

  return (
    <div className="rounded-2xl border border-amber-400/50 bg-amber-50 p-4 text-start dark:bg-amber-500/10">
      <p className="flex items-start gap-2 text-sm font-semibold leading-relaxed text-amber-950 dark:text-amber-100">
        <UserPlus aria-hidden className="mt-0.5 h-5 w-5 flex-none text-amber-600 dark:text-amber-300" />
        {t("access.guest_save_text")}
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Link
          className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-4 font-bold text-amber-950 !no-underline rtl:bg-gradient-to-l"
          href={membersSignUpHref(locale, back)}
        >
          {t("access.guest_lock_cta")}
        </Link>
        <Link
          className="flex min-h-12 flex-1 items-center justify-center rounded-xl border border-slate-300 px-4 font-semibold text-slate-800 !no-underline hover:border-amber-400 dark:border-slate-600 dark:text-slate-100"
          href={`/${locale}/auth/signin?${new URLSearchParams({ redirect: back })}`}
        >
          {t("access.guest_lock_signin")}
        </Link>
      </div>
    </div>
  );
}
