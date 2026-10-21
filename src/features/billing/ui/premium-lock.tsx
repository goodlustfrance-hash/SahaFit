"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Crown, Lock, X } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { cn } from "@/shared/lib/utils";
import { countUsage } from "@/features/usage/lib/count-usage";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

/** The follow-along video sessions are free for every member: they have no lock. */
export type PremiumFeature = "gps" | "heart_live" | "bag_levels" | "programs" | "fridge" | "coach";

/** Link to the offers page, telling it which lock the member came from (the coach tab opens for "coach"). */
export const offersHref = (locale: string, feature: PremiumFeature) => `/${locale}/abonnement?from=${feature}${feature === "coach" ? "&tab=coach" : ""}`;

/** Small gold "Premium" pill with a crown, for locked items. */
export function PremiumBadge({ className }: { className?: string }) {
  const t = useI18n();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 to-amber-500 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-amber-950 shadow-sm",
        className,
      )}
    >
      <Crown aria-hidden className="h-3 w-3" />
      {t("billing.lock.badge")}
    </span>
  );
}

/** A locked feature: what Premium (or a coach plan) brings and the way to it. */
export function PremiumLockCard({
  feature,
  className,
  text,
  secondary,
}: {
  feature: PremiumFeature;
  className?: string;
  text?: string;
  /** Another way to go on (AI credits), under the offers button. */
  secondary?: { href: string; label: string };
}) {
  const t = useI18n();
  const locale = useCurrentLocale();
  // Anonymous count of the locked offers seen, by feature: once per card shown (a dialog shows a new card each time)
  useEffect(() => {
    countUsage("paywall", feature);
  }, [feature]);
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-3xl border border-amber-400/40 bg-gradient-to-br from-[#1c1917] via-[#292016] to-[#451a03] p-5 text-white shadow-lg rtl:bg-gradient-to-bl",
        className,
      )}
    >
      <span aria-hidden className="pointer-events-none absolute -end-10 -top-10 h-32 w-32 rounded-full bg-amber-500/25 blur-2xl" />
      <div className="relative flex items-start gap-3">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-amber-950 shadow-md">
          <Lock aria-hidden className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-base font-black leading-snug">{t(`billing.lock.${feature}.title`)}</p>
          <p className="mt-1 text-sm leading-relaxed text-white/80">{text ?? t(`billing.lock.${feature}.text`)}</p>
        </div>
      </div>
      <Link
        className="relative mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 text-sm font-black text-amber-950 !no-underline shadow-md shadow-amber-500/30 transition hover:brightness-105 rtl:bg-gradient-to-l"
        href={offersHref(locale, feature)}
      >
        <Crown aria-hidden className="h-4 w-4" />
        {feature === "coach" ? t("billing.lock.cta_coach") : t("billing.lock.cta")}
      </Link>
      {secondary && (
        <Link
          className="relative mt-2 flex min-h-11 w-full items-center justify-center rounded-2xl border border-amber-400/60 px-4 text-sm font-bold text-amber-200 !no-underline transition hover:bg-amber-400/10"
          href={secondary.href}
        >
          {secondary.label}
        </Link>
      )}
    </div>
  );
}

/** The lock card in a dialog, for an action refused on tap (start a run, open the camera, pick a level). */
export function PremiumDialog({
  feature,
  open,
  onOpenChange,
  text,
}: {
  feature: PremiumFeature;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  text?: string;
}) {
  const t = useI18n();
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-w-md border-0 bg-transparent p-0 shadow-none dark:bg-transparent [&>button:last-child]:hidden">
        <DialogTitle className="sr-only">{t(`billing.lock.${feature}.title`)}</DialogTitle>
        <div className="relative">
          <PremiumLockCard feature={feature} text={text} />
          <button
            aria-label={t("billing.lock.close")}
            className="absolute end-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
            onClick={() => onOpenChange(false)}
            type="button"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
