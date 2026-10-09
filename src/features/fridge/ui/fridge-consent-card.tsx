"use client";

import Link from "next/link";
import Image from "next/image";
import { Camera, LoaderCircle, Send, ShieldCheck, Stethoscope } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import type { LucideIcon } from "lucide-react";

/**
 * Shown once, before anything is sent: what the Chef IA reads, that the photos, ingredients and choices go to the AI
 * provider (an outside service, named in the privacy policy linked next to it), that SahaFit keeps no photo, and that the
 * numbers are estimates. Accepting is recorded server side (the API sends nothing without it), and a failure shows the
 * server's code; "Not now" goes back to the tools.
 */
export function FridgeConsentCard({ onAccept, pending, failed }: { onAccept(): void; pending: boolean; failed: string | null }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const points: Array<{ icon: LucideIcon; text: string; privacyLink?: boolean }> = [
    { icon: Camera, text: t("fridge.consent.what") },
    { icon: Send, text: t("fridge.consent.provider"), privacyLink: true },
    { icon: ShieldCheck, text: t("fridge.consent.photos") },
    { icon: Stethoscope, text: t("fridge.consent.estimates") },
  ];

  return (
    <section
      aria-labelledby="fridge-consent-title"
      className="overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-sm motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95 dark:border-emerald-400/20 dark:bg-slate-800/60"
    >
      <div className="relative flex items-center gap-3 overflow-hidden bg-gradient-to-br from-[#064e3b] via-[#065f46] to-[#b45309] p-5 text-white rtl:bg-gradient-to-bl">
        <h2 className="relative min-w-0 flex-1 text-xl font-black leading-tight" id="fridge-consent-title">
          {t("fridge.consent.title")}
        </h2>
        <Image alt="" className="relative h-16 w-16 flex-none drop-shadow-[0_8px_24px_rgba(16,185,129,0.45)]" height={64} src="/images/emojis/SahaFitChief.png" width={64} />
      </div>
      <div className="space-y-4 p-5">
        <ul className="space-y-3">
          {points.map(({ icon: Icon, text, privacyLink }) => (
            <li className="flex items-start gap-3" key={text}>
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                <Icon aria-hidden className="h-4 w-4" />
              </span>
              <p className="min-w-0 pt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {text}
                {privacyLink && (
                  <>
                    {" "}
                    <Link className="font-semibold text-emerald-700 underline dark:text-emerald-300" href={`/${locale}/legal/privacy`}>
                      {t("fridge.consent.privacy")}
                    </Link>
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
        {failed && (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300" role="alert">
            {t("fridge.consent.failed")}
            <span className="mt-1 block text-xs opacity-75">{t("fridge.error.code", { code: failed })}</span>
          </p>
        )}
        <button
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 px-5 text-base font-black text-emerald-950 shadow-lg shadow-emerald-500/25 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 active:scale-[0.98] disabled:cursor-wait disabled:opacity-70 rtl:bg-gradient-to-l"
          disabled={pending}
          onClick={onAccept}
          type="button"
        >
          {pending && <LoaderCircle aria-hidden className="h-5 w-5 animate-spin" />}
          {t("fridge.consent.accept")}
        </button>
        <Link
          className="flex min-h-11 items-center justify-center text-sm font-semibold text-slate-600 !no-underline hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          href={`/${locale}/tools`}
        >
          {t("fridge.consent.later")}
        </Link>
      </div>
    </section>
  );
}
