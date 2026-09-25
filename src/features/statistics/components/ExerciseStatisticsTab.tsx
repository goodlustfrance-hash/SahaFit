"use client";

import { useMemo } from "react";
import { RotateCw } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { formatClock } from "../lib/format";
import { exerciseProgress } from "../lib/exercise-progress";
import { useWeightUnit } from "../hooks/use-weight-unit";
import { useStatisticsSessions } from "../hooks/use-statistics-sessions";
import { VolumeChart } from "./VolumeChart";
import { ProgressLineChart } from "./ProgressLineChart";

import type { WeightUnit } from "@/shared/lib/weight-conversion";

import { cn } from "@/shared/lib/utils";
import { StatisticsTimeframe } from "@/shared/constants/statistics";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface ExerciseStatisticsTabProps {
  exerciseId: string;
  /** Unit of the weights; the statistics preference (kg unless lbs was chosen) when omitted */
  unit?: WeightUnit;
  className?: string;
  timeframe: StatisticsTimeframe;
}

/**
 * Charts of one exercise over the timeframe, from the saved sessions (the account's and this device's, a guest's too).
 * What is charted follows what was logged: weight (heaviest set, 1RM, volume), reps only, or time only.
 */
export function ExerciseCharts({ timeframe, exerciseId, unit: unitProp, className }: ExerciseStatisticsTabProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [preferredUnit] = useWeightUnit();
  const unit = unitProp ?? preferredUnit;
  const { sessions, isLoading, isError, refetch } = useStatisticsSessions();

  const progress = useMemo(
    () => exerciseProgress(sessions, exerciseId, { timeframe, unit, now: new Date() }),
    [sessions, exerciseId, timeframe, unit],
  );
  const numberFormat = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }), [locale]);
  const compactFormat = useMemo(() => new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }), [locale]);

  if (isLoading) {
    return (
      <div className={cn("space-y-4", className)}>
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (isError) {
    return (
      <Alert className={className} variant="error">
        <AlertDescription>
          <p>{t("statistics.error_loading_data")}</p>
          <button className="mt-2 inline-flex items-center gap-2 font-semibold underline" onClick={refetch} type="button">
            <RotateCw aria-hidden className="h-4 w-4" />
            {t("statistics.progress.retry")}
          </button>
        </AlertDescription>
      </Alert>
    );
  }

  if (progress.metric === null) {
    return (
      <div
        className={cn(
          "rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-800/60",
          className,
        )}
      >
        <p className="font-semibold text-slate-800 dark:text-slate-100">{t("statistics.no_data_yet")}</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("statistics.progress.no_data_in_period")}</p>
      </div>
    );
  }

  const weight = (value: number) => `${numberFormat.format(value)} ${unit}`;
  const reps = (value: number) => numberFormat.format(value);

  return (
    <div className={cn("space-y-4", className)}>
      {progress.metric === "weight" && (
        <>
          <ProgressLineChart
            color="#f59e0b"
            emptyTitle={t("statistics.no_data_yet")}
            formatValue={weight}
            points={progress.best}
            title={t("statistics.weight_progression")}
          />
          <ProgressLineChart
            color="#8B5CF6"
            emptyHint={t("statistics.progress.add_reps_hint")}
            emptyTitle={t("statistics.no_1rm_data")}
            formatValue={weight}
            note={t("statistics.progress.one_rm_formula")}
            points={progress.oneRepMax}
            title={t("statistics.estimated_1rm")}
          />
          <VolumeChart
            emptyHint={t("statistics.progress.add_reps_hint")}
            emptyTitle={t("statistics.no_volume_data")}
            formatTick={(value) => compactFormat.format(value)}
            formatValue={(value) => `${numberFormat.format(value)} ${unit}`}
            note={t("statistics.volume_calculation")}
            title={t("statistics.weekly_volume")}
            weeks={progress.weeks}
          />
        </>
      )}

      {progress.metric === "reps" && (
        <>
          <ProgressLineChart
            color="#f59e0b"
            emptyTitle={t("statistics.no_data_yet")}
            formatValue={reps}
            points={progress.best}
            title={t("statistics.progress.best_set_reps")}
          />
          <VolumeChart
            emptyTitle={t("statistics.no_volume_data")}
            formatTick={(value) => compactFormat.format(value)}
            formatValue={reps}
            title={t("statistics.progress.weekly_reps")}
            weeks={progress.weeks}
          />
        </>
      )}

      {progress.metric === "time" && (
        <>
          <ProgressLineChart
            color="#f59e0b"
            emptyTitle={t("statistics.no_data_yet")}
            formatValue={formatClock}
            points={progress.best}
            title={t("statistics.progress.longest_set")}
          />
          <VolumeChart
            emptyTitle={t("statistics.no_volume_data")}
            formatValue={formatClock}
            title={t("statistics.progress.weekly_time")}
            weeks={progress.weeks}
          />
        </>
      )}
    </div>
  );
}
