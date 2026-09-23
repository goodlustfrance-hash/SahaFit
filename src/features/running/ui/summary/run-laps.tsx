"use client";

import { Flag } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { formatDistance, formatDuration, formatPace, NO_VALUE } from "../../model/format";
import { isLapDistanceKnown } from "../../model/export";

import type { Lap, RunMode, RunSummary } from "../../model/types";

import { cn } from "@/shared/lib/utils";

interface RunLapsProps {
  laps: readonly Lap[];
  mode: RunMode;
  distanceSource: RunSummary["distanceSource"];
}

/**
 * Laps table: exact lap distance, time and pace; incomplete laps are marked and explained. A lap distance nobody
 * measured (treadmill laps, a run without distance) is "—", never "0 m".
 */
export function RunLaps({ laps, mode, distanceSource }: RunLapsProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const known = laps.map((lap) => isLapDistanceKnown(lap, laps, { mode, distanceSource }));
  const hasIncomplete = laps.some((lap) => !lap.complete);
  const treadmillUnknown = mode === "treadmill" && known.some((value) => !value);
  // The fastest complete lap is highlighted; an incomplete one is never presented as a best
  const fastest = laps.reduce<number | null>((best, lap, position) => {
    if (!known[position] || !lap.complete || lap.paceSecPerKm === null || !(lap.paceSecPerKm > 0)) return best;
    return best === null || lap.paceSecPerKm < best ? lap.paceSecPerKm : best;
  }, null);

  return (
    <section aria-labelledby="run-laps-title" className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white" id="run-laps-title">
        <Flag aria-hidden className="h-5 w-5 text-amber-500" />
        {t("running_history.laps.title")}
      </h2>
      {laps.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("running_history.laps.none")}</p>
      ) : (
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-[20rem] text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <th className="px-1 pb-2 text-start font-semibold" scope="col">
                  {t("running_history.laps.number")}
                </th>
                <th className="px-1 pb-2 text-end font-semibold" scope="col">
                  {t("running_history.laps.distance")}
                </th>
                <th className="px-1 pb-2 text-end font-semibold" scope="col">
                  {t("running_history.laps.duration")}
                </th>
                <th className="px-1 pb-2 text-end font-semibold" scope="col">
                  {t("running_history.laps.pace")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
              {laps.map((lap, position) => {
                const isFastest = fastest !== null && known[position] && lap.complete && lap.paceSecPerKm === fastest && laps.length > 1;
                const pace = known[position] ? formatPace(lap.paceSecPerKm) : NO_VALUE;
                return (
                  <tr className={cn(isFastest && "bg-amber-500/10")} key={`${lap.index}-${position}`}>
                    <td className="px-1 py-2 align-top">
                      <span className="font-bold tabular-nums text-slate-900 dark:text-white" dir="ltr">
                        {position + 1}
                      </span>
                      <span className="ms-2 text-xs text-slate-500 dark:text-slate-400">{t(`running_history.laps.kind_${lap.kind}`)}</span>
                      {!lap.complete ? (
                        <span className="ms-2 inline-block rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                          {t("running_history.laps.incomplete")}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-1 py-2 text-end align-top tabular-nums text-slate-800 dark:text-slate-100">
                      <span dir="ltr">{known[position] ? formatDistance(lap.distanceM, locale) : NO_VALUE}</span>
                    </td>
                    <td className="px-1 py-2 text-end align-top tabular-nums text-slate-800 dark:text-slate-100">
                      <span dir="ltr">{formatDuration(lap.durationMs)}</span>
                    </td>
                    <td className="px-1 py-2 text-end align-top font-semibold tabular-nums text-slate-900 dark:text-white">
                      <span dir="ltr">
                        {pace}
                        {pace !== NO_VALUE ? <span className="ms-0.5 text-xs font-normal text-slate-500">{t("running_history.per_km")}</span> : null}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {hasIncomplete ? <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t("running_history.laps.incomplete_hint")}</p> : null}
      {treadmillUnknown ? <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("running_history.laps.treadmill_hint")}</p> : null}
    </section>
  );
}
