"use client";

import Link from "next/link";
import { ArrowRight, LocateFixed } from "lucide-react";
import { useCurrentLocale } from "locales/client";

import { androidUpdateTexts } from "../i18n/android-update-texts";

import { paths } from "@/shared/constants/paths";

/**
 * The share page on an Android phone's browser: the Android app comes first (in Chrome the GPS stops with the screen,
 * the app keeps recording), the web app stays below as the other option. Never shown in the apps themselves.
 */
export function AndroidAppRecommendation() {
  const locale = useCurrentLocale();
  const t = androidUpdateTexts(locale);

  return (
    <section className="mb-5 break-words rounded-2xl border border-amber-400/40 bg-gradient-to-br from-[#2a1d10] via-[#17120d] to-[#0f0c0a] p-5 text-[#f7f1e8] shadow-[0_24px_50px_-28px_rgba(245,158,11,0.7)] rtl:bg-gradient-to-bl">
      <span className="inline-flex rounded-full bg-amber-400/15 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-amber-300">{t.share_badge}</span>
      <h2 className="mt-3 flex items-start gap-2 text-lg font-bold">
        <LocateFixed aria-hidden className="mt-0.5 h-5 w-5 flex-none text-amber-400" />
        <span className="min-w-0">{t.share_title}</span>
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-[#f7f1e8]/75">{t.share_text}</p>
      <Link
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-5 py-3 text-base font-bold text-amber-950 !no-underline shadow-md transition hover:brightness-105 rtl:bg-gradient-to-l"
        href={`/${locale}${paths.androidApp}`}
      >
        {t.share_button}
        <ArrowRight aria-hidden className="h-5 w-5 rtl:rotate-180" />
      </Link>
      <p className="mt-4 text-xs leading-relaxed text-[#f7f1e8]/60">{t.share_alternative}</p>
    </section>
  );
}
