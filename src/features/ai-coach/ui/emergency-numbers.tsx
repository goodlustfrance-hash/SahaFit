"use client";

import { useState } from "react";
import { HeartHandshake, Phone, Siren } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { FALLBACK_EMERGENCY, countriesForMember, dialable, numbersForCountry, type CountryNumbers } from "../model/crisis-lines";

import { cn } from "@/shared/lib/utils";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** The country's name in the page's language (the browser knows them all), its code when it cannot say. */
function countryName(locale: string, code: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** A number to call: one tap dials it. Written left to right, Arabic included. */
function NumberLink({ number, strong = false }: { number: string; strong?: boolean }) {
  const t = useI18n();
  return (
    <a
      aria-label={t("ai_coach.emergency.call", { number })}
      className={cn(
        "inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-black tabular-nums !no-underline transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500",
        strong
          ? "bg-red-600 text-white hover:bg-red-700"
          : "border border-slate-300 bg-white text-slate-900 hover:border-amber-400 dark:border-white/15 dark:bg-white/5 dark:text-white",
      )}
      dir="ltr"
      href={`tel:${dialable(number)}`}
    >
      <Phone aria-hidden className="h-3.5 w-3.5" />
      {number}
    </a>
  );
}

/** The emergency numbers and the crisis lines of one country. */
function CountryNumbersList({ entry, strong }: { entry: CountryNumbers; strong: boolean }) {
  const t = useI18n();
  return (
    <div className="space-y-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="min-w-0 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("ai_coach.emergency.emergency")}</span>
        {entry.emergency.map((number) => (
          <NumberLink key={number} number={number} strong={strong} />
        ))}
      </div>
      {entry.crisis.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("ai_coach.emergency.crisis")}</p>
          <ul className="space-y-1.5">
            {entry.crisis.map((line) => (
              <li className="flex min-w-0 flex-wrap items-center gap-2" key={line.number}>
                <NumberLink number={line.number} />
                {/* The line's own name, in its own language */}
                <span className="min-w-0 break-words text-sm text-slate-700 dark:text-slate-200" dir="auto">
                  {line.name}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

interface EmergencyNumbersDialogProps {
  /** The member's country, from the request (crisis-lines.ts countryFromHeader); null when unknown. */
  country: string | null;
  open: boolean;
  onOpenChange(open: boolean): void;
}

/** Every emergency and crisis number SahaFit knows, the member's country first, then the others, then the fallback. */
export function EmergencyNumbersDialog({ country, open, onOpenChange }: EmergencyNumbersDialogProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const own = numbersForCountry(country);
  const others = countriesForMember(country).filter((entry) => entry !== own);
  const elsewhere = (
    <p className="rounded-2xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-800 dark:bg-white/5 dark:text-slate-100">
      {t("ai_coach.emergency.elsewhere", { number: FALLBACK_EMERGENCY })}
    </p>
  );

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[85dvh] max-w-lg rounded-2xl text-start">
        <DialogHeader className="pe-8 text-start sm:text-start">
          <DialogTitle className="flex items-center gap-2 text-lg font-black">
            <Siren aria-hidden className="h-5 w-5 flex-none text-red-600 dark:text-red-400" />
            {t("ai_coach.emergency.title")}
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t("ai_coach.emergency.intro")}</DialogDescription>
        </DialogHeader>

        {own ? (
          <section className="space-y-3 rounded-2xl border-2 border-red-200 bg-red-50/60 p-4 dark:border-red-500/30 dark:bg-red-500/10">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              {countryName(locale, own.country)}
              <span className="ms-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{t("ai_coach.emergency.your_country")}</span>
            </h3>
            <CountryNumbersList entry={own} strong />
          </section>
        ) : (
          elsewhere
        )}

        <section className="space-y-3">
          <h3 className="text-sm font-black uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("ai_coach.emergency.others")}</h3>
          <ul className="divide-y divide-slate-200 dark:divide-white/10">
            {others.map((entry) => (
              <li className="space-y-2 py-3" key={entry.country}>
                <p className="font-bold text-slate-900 dark:text-white">{countryName(locale, entry.country)}</p>
                <CountryNumbersList entry={entry} strong={false} />
              </li>
            ))}
          </ul>
          {own && elsewhere}
        </section>
        <DialogClose asChild>
          <button
            className="flex min-h-11 w-full items-center justify-center rounded-full border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 transition hover:border-amber-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:border-white/15 dark:bg-white/5 dark:text-slate-100"
            type="button"
          >
            {t("ai_coach.emergency.close")}
          </button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

/** The chat footer's "Emergency numbers" button, which opens the list. */
export function EmergencyNumbersButton({ country, className }: { country: string | null; className?: string }) {
  const t = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className={cn(
          "inline-flex items-center gap-1 font-bold text-red-700 underline underline-offset-2 hover:text-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:text-red-300 dark:hover:text-red-200",
          className,
        )}
        onClick={() => setOpen(true)}
        type="button"
      >
        <Siren aria-hidden className="h-3 w-3 flex-none" />
        {t("ai_coach.emergency.button")}
      </button>
      <EmergencyNumbersDialog country={country} onOpenChange={setOpen} open={open} />
    </>
  );
}

/**
 * Under an answer that was refused or failed: the member's own crisis line and emergency numbers (112 when the
 * country is unknown), and the whole list. A message that got no answer may be the one that needed it most.
 */
export function CrisisNumbers({ country }: { country: string | null }) {
  const t = useI18n();
  const [open, setOpen] = useState(false);
  const own = numbersForCountry(country);
  const numbers = own ? [...own.crisis.map((line) => line.number), ...own.emergency] : [FALLBACK_EMERGENCY];

  return (
    <div className="flex min-w-0 basis-full flex-wrap items-center gap-2 border-t border-current/15 pt-2">
      <HeartHandshake aria-hidden className="h-4 w-4 flex-none" />
      <p className="min-w-0 text-sm font-semibold">{t("ai_coach.emergency.failure")}</p>
      {numbers.map((number, index) => (
        <NumberLink key={number} number={number} strong={index === 0} />
      ))}
      <button
        className="text-sm font-bold underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
        onClick={() => setOpen(true)}
        type="button"
      >
        {t("ai_coach.emergency.see_all")}
      </button>
      <EmergencyNumbersDialog country={country} onOpenChange={setOpen} open={open} />
    </div>
  );
}
