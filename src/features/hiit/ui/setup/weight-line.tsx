"use client";

import { Flame, Loader2 } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { hiitHref } from "../../hiit-paths";

import type { WeightStatus } from "@/features/running/ui/setup/use-setup-data";

import { cn } from "@/shared/lib/utils";
import { formatNumber } from "@/features/running/ui/format-ui";
import { Link } from "@/components/ui/link";

export interface ProfileWeight {
  status: WeightStatus;
  weightKg: number | null;
}

/**
 * Whether calories will be estimated: only with the real weight of the profile (never a default one). A guest is asked to
 * sign in, a signed-in user without a weight to complete the profile.
 */
export function WeightLine({ weight }: { weight: ProfileWeight }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const known = (weight.status === "ready" || weight.status === "cached") && weight.weightKg !== null;

  let text: string;
  let action: { href: string; label: string } | null = null;
  if (known) {
    const value = formatNumber(weight.weightKg, locale, 1);
    text = weight.status === "cached" ? t("hiit.weight.cached", { weight: value }) : t("hiit.weight.ready", { weight: value });
  } else if (weight.status === "loading") text = t("hiit.weight.loading");
  else if (weight.status === "guest") {
    text = t("hiit.weight.guest");
    // Back to the timer once signed in (a visitor may use it without an account)
    action = { href: `/${locale}/auth/signin?${new URLSearchParams({ redirect: hiitHref(locale) })}`, label: t("hiit.weight.sign_in") };
  } else if (weight.status === "error") text = t("hiit.weight.error");
  else {
    text = t("hiit.weight.missing");
    action = { href: `/${locale}/onboarding`, label: t("hiit.weight.edit_profile") };
  }

  return (
    <div className="flex items-start gap-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
      {weight.status === "loading" ? (
        <Loader2 aria-hidden className="mt-0.5 h-5 w-5 flex-none animate-spin text-slate-400" />
      ) : (
        <Flame aria-hidden className={cn("mt-0.5 h-5 w-5 flex-none", known ? "text-amber-500" : "text-slate-400")} />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("hiit.weight.label")}</p>
        <p className="text-sm leading-snug text-slate-700 dark:text-slate-200">{text}</p>
        {action && (
          <Link className="mt-1 inline-flex min-h-12 items-center text-sm font-bold text-amber-700 dark:text-amber-400" href={action.href}>
            {action.label}
          </Link>
        )}
      </div>
    </div>
  );
}
