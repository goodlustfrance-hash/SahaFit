"use client";

import { BadgeCheck, Info, ShieldAlert } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { formatCount, formatMeters, formatRatioPercent } from "./run-numbers";

import type { FixStatus, QualityReport } from "../../model/types";

const REJECTED_ORDER: Array<Exclude<FixStatus, "accepted">> = ["inaccurate", "jump", "stale", "duplicate", "out_of_order", "invalid", "candidate"];

/** Plain-words report on the GPS data behind the numbers: coverage, positions set aside and why, warnings. */
export function RunQuality({ quality, algorithmVersion }: { quality: QualityReport; algorithmVersion: string }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const noGps = quality.flags.includes("no_gps");
  // "Part of the run was not observed" only when active time really was (a reopening during a pause misses nothing:
  // it is listed in the interruptions and flagged "recovered")
  const flags = quality.flags.filter((flag) => flag !== "partial" || quality.unobservedMs > 0);
  const count = (status: FixStatus) => {
    const value = quality.rejected[status];
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
  };
  const rejected = REJECTED_ORDER.map((status) => ({ status, value: count(status) })).filter((entry) => entry.value > 0);
  const setAside = rejected.reduce((sum, entry) => sum + entry.value, 0);
  const paused = count("paused");
  const coverage = Math.min(Math.max(Number.isFinite(quality.coverage) ? quality.coverage : 0, 0), 1);

  const rows: Array<{ label: string; value: string }> = [];
  if (!noGps) {
    rows.push({ label: t("running_history.quality.accepted"), value: formatCount(quality.acceptedFixes, locale) });
    rows.push({ label: t("running_history.quality.set_aside"), value: formatCount(setAside, locale) });
    rows.push({
      label: t("running_history.quality.median_accuracy"),
      value:
        quality.medianAccuracyM === null
          ? "—"
          : t("running_history.quality.accuracy_value", { value: formatMeters(quality.medianAccuracyM, locale) }),
    });
  }
  rows.push({ label: t("running_history.quality.gap_count"), value: formatCount(quality.gapCount, locale) });
  if (quality.hiddenCount > 0) rows.push({ label: t("running_history.quality.background_count"), value: formatCount(quality.hiddenCount, locale) });
  if (quality.clockAdjustments > 0) {
    rows.push({ label: t("running_history.quality.clock_count"), value: formatCount(quality.clockAdjustments, locale) });
  }

  return (
    <section aria-labelledby="run-quality-title" className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
      <h2 className="mb-3 text-lg font-bold text-slate-900 dark:text-white" id="run-quality-title">
        {t("running_history.quality.title")}
      </h2>

      {!noGps ? (
        <div className="mb-4">
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t("running_history.quality.coverage")}</span>
            <span className="text-lg font-black tabular-nums text-slate-900 dark:text-white" dir="ltr">
              {formatRatioPercent(coverage, locale)}
            </span>
          </div>
          <div
            aria-label={t("running_history.quality.coverage")}
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={Math.floor(coverage * 100)}
            className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
            role="progressbar"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] rtl:bg-gradient-to-l"
              style={{ width: `${Math.floor(coverage * 100)}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("running_history.quality.coverage_hint")}</p>
        </div>
      ) : null}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {rows.map((row) => (
          <div className="flex flex-col" key={row.label}>
            <dt className="text-xs text-slate-500 dark:text-slate-400">{row.label}</dt>
            <dd className="font-semibold tabular-nums text-slate-900 dark:text-white">
              <span dir="ltr">{row.value}</span>
            </dd>
          </div>
        ))}
      </dl>

      {rejected.length > 0 || paused > 0 ? (
        <div className="mt-4">
          <h3 className="mb-1 text-sm font-semibold text-slate-700 dark:text-slate-200">{t("running_history.quality.rejected_title")}</h3>
          <ul className="space-y-0.5 text-sm text-slate-600 dark:text-slate-300">
            {rejected.map(({ status, value }) => (
              <li key={status}>
                <span className="font-semibold tabular-nums" dir="ltr">
                  {formatCount(value, locale)}
                </span>{" "}
                {t(`running_history.quality.rejected.${status}`)}
              </li>
            ))}
            {paused > 0 ? (
              <li>
                <span className="font-semibold tabular-nums" dir="ltr">
                  {formatCount(paused, locale)}
                </span>{" "}
                {t("running_history.quality.rejected.paused")}
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}

      <div className="mt-4">
        <h3 className="mb-1 text-sm font-semibold text-slate-700 dark:text-slate-200">{t("running_history.quality.flags_title")}</h3>
        {flags.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <BadgeCheck aria-hidden className="h-4 w-4 flex-none text-emerald-500" />
            {t("running_history.quality.all_good")}
          </p>
        ) : (
          <ul className="space-y-1.5">
            {flags.map((flag) => {
              const warning = flag === "low_accuracy" || flag === "few_points" || flag === "background_interrupted" || flag === "partial";
              const Icon = warning ? ShieldAlert : Info;
              return (
                <li className="flex gap-2 text-sm text-slate-700 dark:text-slate-200" key={flag}>
                  <Icon aria-hidden className={warning ? "mt-0.5 h-4 w-4 flex-none text-amber-500" : "mt-0.5 h-4 w-4 flex-none text-sky-500"} />
                  <span>{t(`running_history.quality.flags.${flag}`)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p className="mt-4 text-[11px] text-slate-400 dark:text-slate-500">
        {t("running_history.quality.algorithm", { version: algorithmVersion })}
      </p>
    </section>
  );
}
