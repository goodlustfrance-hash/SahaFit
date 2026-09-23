"use client";

import { Activity, CirclePause, Clock, Flame, Footprints, Gauge, Hourglass, Mountain, Route, Timer, Zap } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { distanceParts, formatDuration, formatPace, kcalParts, NO_VALUE, speedKmhParts } from "../../model/format";
import { useReasonText } from "./use-reason-text";
import { formatCount, formatMeters } from "./run-numbers";
import { ProvenanceBadge } from "./provenance-badge";
import { summaryProvenance } from "./metric-provenance";

import type { LucideIcon } from "lucide-react";
import type { RunMode, RunSummary } from "../../model/types";
import type { MetricProvenance } from "./metric-provenance";

import { cn } from "@/shared/lib/utils";

interface MetricProps {
  icon: LucideIcon;
  label: string;
  value: string;
  unit?: string | null;
  provenance: MetricProvenance;
  reason: string | null;
  hero?: boolean;
  className?: string;
}

function Metric({ icon: Icon, label, value, unit, provenance, reason, hero = false, className }: MetricProps) {
  const unavailable = provenance.kind === "unavailable" || value === NO_VALUE;
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col rounded-2xl border p-3 sm:p-4",
        className,
        hero
          ? "border-amber-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 text-white shadow-lg shadow-amber-900/10"
          : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/60",
      )}
    >
      <div className="flex items-center gap-2">
        <Icon aria-hidden className={cn("h-4 w-4 flex-none", hero ? "text-amber-400" : "text-amber-500")} />
        <span className={cn("truncate text-xs font-semibold uppercase tracking-wide", hero ? "text-slate-300" : "text-slate-500 dark:text-slate-400")}>
          {label}
        </span>
      </div>
      <p className={cn("mt-2 font-black tabular-nums", hero ? "text-3xl sm:text-4xl" : "text-xl sm:text-2xl")}>
        <span className="inline-flex flex-wrap items-baseline gap-x-1" dir="ltr">
          <span className={cn(unavailable && (hero ? "text-slate-500" : "text-slate-400 dark:text-slate-500"))}>{value}</span>
          {unit && !unavailable ? (
            <span className={cn("text-sm font-semibold", hero ? "text-amber-300" : "text-slate-500 dark:text-slate-400")}>{unit}</span>
          ) : null}
        </span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <ProvenanceBadge kind={provenance.kind} />
      </div>
      {reason ? <p className={cn("mt-1 text-xs leading-snug", hero ? "text-slate-300" : "text-slate-500 dark:text-slate-400")}>{reason}</p> : null}
    </div>
  );
}

interface RunMetricsProps {
  summary: RunSummary;
  mode: RunMode;
}

/** Every number of the run with where it comes from; "—" and a short reason when it cannot be given. */
export function RunMetrics({ summary, mode }: RunMetricsProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const reasonText = useReasonText();
  const p = summaryProvenance(summary, mode);

  const distance = p.distance.kind === "unavailable" ? null : distanceParts(summary.distanceM, locale);
  const speed = p.pace.kind === "unavailable" ? null : speedKmhParts(summary.avgSpeedMps, locale);
  const kcal = p.calories.kind === "unavailable" ? null : kcalParts(summary.calories.activeKcal, locale);
  const pace = p.pace.kind === "unavailable" ? NO_VALUE : formatPace(summary.avgPaceSecPerKm);
  const elevation =
    p.elevation.kind === "unavailable"
      ? NO_VALUE
      : `+${formatMeters(summary.elevation.gainM, locale)} / −${formatMeters(summary.elevation.lossM, locale)}`;

  return (
    <section aria-labelledby="run-metrics-title" className="space-y-3">
      <h2 className="sr-only" id="run-metrics-title">
        {t("running_history.metrics.title")}
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Metric
          className="col-span-2 sm:col-span-1"
          hero
          icon={Route}
          label={t("running_history.metrics.distance")}
          provenance={p.distance}
          reason={reasonText(p.distance.reason, summary)}
          unit={distance?.unit}
          value={distance?.value ?? NO_VALUE}
        />
        <Metric
          hero
          icon={Timer}
          label={t("running_history.metrics.active_time")}
          provenance={p.activeTime}
          reason={null}
          value={formatDuration(summary.activeMs)}
        />
        <Metric
          hero
          icon={Gauge}
          label={t("running_history.metrics.avg_pace")}
          provenance={p.pace}
          reason={reasonText(p.pace.reason, summary)}
          unit={t("running_history.per_km")}
          value={pace}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Metric
          icon={Clock}
          label={t("running_history.metrics.elapsed_time")}
          provenance={p.elapsedTime}
          reason={null}
          value={formatDuration(summary.elapsedMs)}
        />
        <Metric
          icon={CirclePause}
          label={t("running_history.metrics.paused_time")}
          provenance={p.elapsedTime}
          reason={null}
          value={formatDuration(summary.pausedMs)}
        />
        <Metric
          icon={Hourglass}
          label={t("running_history.metrics.moving_time")}
          provenance={p.movingTime}
          reason={reasonText(p.movingTime.reason, summary)}
          value={p.movingTime.kind === "unavailable" ? NO_VALUE : formatDuration(summary.movingMs)}
        />
        <Metric
          icon={Zap}
          label={t("running_history.metrics.avg_speed")}
          provenance={p.pace}
          reason={null}
          unit={speed?.unit}
          value={speed?.value ?? NO_VALUE}
        />
        <Metric
          icon={Flame}
          label={t("running_history.metrics.calories")}
          provenance={p.calories}
          reason={reasonText(p.calories.reason, summary)}
          unit={kcal?.unit}
          value={kcal?.value ?? NO_VALUE}
        />
        <Metric
          icon={Footprints}
          label={t("running_history.metrics.steps")}
          provenance={p.steps}
          reason={reasonText(p.steps.reason, summary)}
          value={p.steps.kind === "unavailable" ? NO_VALUE : formatCount(summary.steps.count, locale)}
        />
        <Metric
          icon={Activity}
          label={t("running_history.metrics.cadence")}
          provenance={p.cadence}
          reason={p.cadence.kind === "unavailable" ? reasonText(p.cadence.reason, summary) : null}
          unit={t("running_history.metrics.cadence_unit")}
          value={p.cadence.kind === "unavailable" ? NO_VALUE : formatCount(summary.steps.cadenceSpm, locale)}
        />
        <Metric
          icon={Mountain}
          label={t("running_history.metrics.elevation")}
          provenance={p.elevation}
          reason={reasonText(p.elevation.reason, summary)}
          unit={p.elevation.kind === "unavailable" ? null : "m"}
          value={elevation}
        />
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">{t("running_history.metrics.legend")}</p>
    </section>
  );
}
