"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { Play } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";
import { ExerciseAttributeNameEnum } from "@prisma/client";

import { formatLongDay } from "../lib/format";
import { trainedExercises } from "../lib/exercise-progress";
import { useWeightUnit } from "../hooks/use-weight-unit";
import { useStatisticsSessions } from "../hooks/use-statistics-sessions";
import { TimeframeSelector } from "./TimeframeSelector";
import { ExerciseCharts } from "./ExerciseStatisticsTab";

import type { WeightUnit } from "@/shared/lib/weight-conversion";
import type { WorkoutSessionExercise } from "@/features/workout-session/types/workout-set";

import { cn } from "@/shared/lib/utils";
import { getAttributeValueLabel } from "@/shared/lib/attribute-value-translation";
import { DEFAULT_TIMEFRAME, StatisticsTimeframe } from "@/shared/constants/statistics";
import { ExerciseVideoModal } from "@/features/workout-builder/ui/exercise-video-modal";
import { getExerciseAttributesValueOf } from "@/entities/exercise/shared/muscles";
import { useExerciseName } from "@/entities/exercise/hooks/use-exercise-i18n";
import { SimpleSelect } from "@/components/ui/simple-select";

const WEIGHT_UNITS: WeightUnit[] = ["kg", "lbs"];

const card = "rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60";

/**
 * Progress by exercise: the user picks one of the exercises they trained (most recent first, the latest one is shown
 * at once) and sees its charts. The list comes from the same sessions as the overview, so a guest, a HIIT timer
 * session or guided bag rounds count too; the exercise catalog is not offered, its exercises have no data to chart.
 */
export function ExercisesBrowser() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const nameOf = useExerciseName();
  const { sessions, isLoading, isError } = useStatisticsSessions();
  const exercises = useMemo(() => trainedExercises(sessions), [sessions]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<StatisticsTimeframe>(DEFAULT_TIMEFRAME);
  const [unit, setUnit] = useWeightUnit();
  const [showVideo, setShowVideo] = useState(false);

  if (isLoading) {
    return <div className="h-72 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />;
  }

  // The overview above already says the sessions could not be loaded, with a retry button
  if (isError) return null;

  if (exercises.length === 0) {
    return (
      <div className={cn(card, "text-center")}>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t("statistics.progress.no_trained_exercise")}</p>
      </div>
    );
  }

  const selected = exercises.find((exercise) => exercise.id === selectedId) ?? exercises[0];
  const exercise: WorkoutSessionExercise = { ...selected.exercise, attributes: selected.exercise.attributes ?? [] };
  const displayName = (item: WorkoutSessionExercise) => nameOf(item);
  const attributeLabels = (name: ExerciseAttributeNameEnum) =>
    getExerciseAttributesValueOf(exercise, name).map((value) => getAttributeValueLabel(value, t));
  const equipment = attributeLabels(ExerciseAttributeNameEnum.EQUIPMENT);
  const muscles = attributeLabels(ExerciseAttributeNameEnum.PRIMARY_MUSCLE);
  const hasVideo = Boolean(exercise.fullVideoUrl || exercise.fullVideoImageUrl);

  return (
    <section className="space-y-4">
      <div className={cn(card, "flex flex-col gap-3 sm:flex-row sm:items-center")}>
        <SimpleSelect
          aria-label={t("statistics.select_exercise")}
          className="sm:flex-1"
          onValueChange={setSelectedId}
          options={exercises.map((item) => ({ value: item.id, label: displayName(item.exercise) }))}
          value={selected.id}
        />
        <div className="flex items-center gap-2">
          <TimeframeSelector className="flex-1 sm:w-36 sm:flex-none" onSelect={setTimeframe} selected={timeframe} />
          {selected.metric === "weight" && (
            <div aria-label={t("statistics.weight")} className="flex flex-none rounded-full border border-slate-300 p-0.5 dark:border-slate-600" role="group">
              {WEIGHT_UNITS.map((option) => (
                <button
                  aria-pressed={unit === option}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-sm font-semibold transition-colors",
                    unit === option ? "bg-amber-500 text-amber-950" : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
                  )}
                  key={option}
                  onClick={() => setUnit(option)}
                  type="button"
                >
                  {option}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className={cn(card, "flex items-center gap-4")}>
        {exercise.fullVideoImageUrl ? (
          <div className="relative h-16 w-16 flex-none overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
            <Image alt="" className="object-cover" fill sizes="64px" src={exercise.fullVideoImageUrl} />
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg font-bold text-slate-900 dark:text-white">{displayName(exercise)}</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t("statistics.progress.last_trained", { date: formatLongDay(selected.lastTrainedAt, locale) })}
          </p>
          {equipment.length > 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t("statistics.equipment_label")} <span className="text-slate-700 dark:text-slate-200">{equipment.join(", ")}</span>
            </p>
          )}
          {muscles.length > 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t("statistics.primary_muscle_label")} <span className="text-slate-700 dark:text-slate-200">{muscles.join(", ")}</span>
            </p>
          )}
        </div>
        {hasVideo && (
          <button
            className="flex flex-none items-center gap-1.5 rounded-full border border-amber-500 px-3 py-1.5 text-sm font-semibold text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
            onClick={() => setShowVideo(true)}
            type="button"
          >
            <Play aria-hidden className="h-4 w-4" />
            {t("statistics.tabs.video")}
          </button>
        )}
      </div>

      <ExerciseCharts exerciseId={selected.id} timeframe={timeframe} unit={unit} />

      {hasVideo && <ExerciseVideoModal exercise={exercise} onOpenChange={setShowVideo} open={showVideo} />}
    </section>
  );
}
