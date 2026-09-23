"use client";

import { AppWindow, MapPinOff, SatelliteDish, ShieldCheck } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { formatDistance, formatDuration } from "../../model/format";
import { formatTimeOfDay } from "./run-dates";

import type { GapSummary } from "../../model/types";

const REASON_ICONS = {
  signal_lost: SatelliteDish,
  app_interrupted: AppWindow,
  relocation: MapPinOff,
} as const;

/** Periods without observation: when, how long, why. Nothing is ever filled in for them. */
export function RunInterruptions({ gaps, unobservedMs }: { gaps: readonly GapSummary[]; unobservedMs: number }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const valid = gaps.filter((gap) => Number.isFinite(gap.from) && Number.isFinite(gap.to) && gap.to >= gap.from);

  return (
    <section aria-labelledby="run-gaps-title" className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
      <h2 className="mb-3 text-lg font-bold text-slate-900 dark:text-white" id="run-gaps-title">
        {t("running_history.gaps.title")}
      </h2>
      {valid.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <ShieldCheck aria-hidden className="h-4 w-4 flex-none text-emerald-500" />
          {t("running_history.gaps.none")}
        </p>
      ) : (
        <>
          <ol className="space-y-2">
            {valid.map((gap, index) => {
              const Icon = REASON_ICONS[gap.reason];
              return (
                <li className="flex gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/50" key={`${gap.from}-${index}`}>
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    <Icon aria-hidden className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 dark:text-white">{t(`running_history.gaps.reason_${gap.reason}`)}</p>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      <span className="tabular-nums" dir="ltr">
                        {formatTimeOfDay(gap.from, locale)} – {formatTimeOfDay(gap.to, locale)}
                      </span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      {t("running_history.gaps.duration", { duration: formatDuration(gap.to - gap.from) })}
                    </p>
                    {gap.straightLineM !== null && Number.isFinite(gap.straightLineM) && gap.straightLineM >= 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t("running_history.gaps.straight_line", { distance: formatDistance(gap.straightLineM, locale) })}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
          {unobservedMs > 0 ? (
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              {t("running_history.gaps.unobserved", { time: formatDuration(unobservedMs) })}
            </p>
          ) : null}
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("running_history.gaps.note")}</p>
        </>
      )}
    </section>
  );
}
