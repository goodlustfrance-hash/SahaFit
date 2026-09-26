"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Flame, HeartPulse } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { assessEffort, assessRestingHeartRate, KCAL_MIN_BPM, keytelKcalPerMinute, RESTING_BANDS } from "../model/heart-assessment";
import { PulseMeasure } from "./pulse-measure";

import type { Sex } from "../model/heart-assessment";
import type { PulseKind } from "./pulse-measure";

import { cn } from "@/shared/lib/utils";

export type ZoneKey = "warm_up" | "fat_burn" | "aerobic" | "anaerobic" | "vo2_max";

export interface CheckZone {
  key: ZoneKey;
  name: string;
  minHR: number;
  maxHR: number;
  barColor: string;
}

// Athlete (green) to "needs work" (red); literal classes for Tailwind
const BAND_COLORS = ["bg-emerald-600", "bg-emerald-500", "bg-lime-500", "bg-yellow-400", "bg-amber-500", "bg-orange-500", "bg-red-500"];
const BAND_TEXT = [
  "text-emerald-700 dark:text-emerald-300",
  "text-emerald-700 dark:text-emerald-300",
  "text-lime-700 dark:text-lime-300",
  "text-yellow-700 dark:text-yellow-300",
  "text-amber-700 dark:text-amber-300",
  "text-orange-700 dark:text-orange-300",
  "text-red-700 dark:text-red-300",
];

/** A marker ("you're here") above a bar made of segments. */
function Marker({ percent, label }: { percent: number; label: string }) {
  return (
    <div
      className="absolute -top-7 flex -translate-x-1/2 flex-col items-center"
      style={{ left: `${Math.max(4, Math.min(96, percent))}%` }}
    >
      <span className="whitespace-nowrap rounded-full bg-gray-900 px-2 py-0.5 text-[11px] font-bold text-white dark:bg-white dark:text-gray-900">
        {label}
      </span>
      <span aria-hidden className="h-0 w-0 border-x-[6px] border-t-[6px] border-x-transparent border-t-gray-900 dark:border-t-white" />
    </div>
  );
}

function RestRecap({ bpm, age, sex, onClear }: { bpm: number; age: number; sex: Sex; onClear: () => void }) {
  const t = useI18n();
  const assessment = assessRestingHeartRate(bpm, age, sex);
  const { limits, level } = assessment;
  // Where the pulse sits inside its band (the first and last bands get a width of 8 bpm)
  const low = level === 0 ? limits[0] - 8 : limits[level - 1] + 1;
  const high = level === limits.length ? limits[limits.length - 1] + 8 : limits[level];
  const inBand = Math.max(0, Math.min(1, (bpm - low) / Math.max(1, high - low)));
  const percent = ((level + inBand) / RESTING_BANDS.length) * 100;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-2xl font-black text-gray-900 dark:text-white">{t("heart_rate.result", { bpm })}</p>
        <span className={cn("rounded-full px-3 py-1 text-sm font-bold text-white", BAND_COLORS[level])}>
          {t(`heart_rate.bands.${assessment.band}`)}
        </span>
      </div>

      <div className="pt-8" dir="ltr">
        <div className="relative">
          <Marker label={t("heart_rate.you_are_here")} percent={percent} />
          <div className="flex h-3 overflow-hidden rounded-full">
            {BAND_COLORS.map((color, index) => (
              <div className={cn("h-full flex-1", color, index === level ? "opacity-100" : "opacity-40")} key={color + index} />
            ))}
          </div>
        </div>
        {/* The limits between the bands, under their place */}
        <div className="relative mt-1 h-4 text-[10px] tabular-nums text-gray-500 dark:text-gray-400">
          {limits.map((limit, index) => (
            <span className="absolute -translate-x-1/2" key={limit} style={{ left: `${((index + 1) / RESTING_BANDS.length) * 100}%` }}>
              {limit}
            </span>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs font-semibold">
          <span className={BAND_TEXT[0]}>{t("heart_rate.bands.athlete")}</span>
          <span className={BAND_TEXT[6]}>{t("heart_rate.bands.poor")}</span>
        </div>
      </div>

      <p className={cn("text-sm font-medium leading-relaxed", BAND_TEXT[level])}>{t(`heart_rate.band_text.${assessment.band}`)}</p>
      {assessment.flag && (
        <p className="flex items-start gap-2 rounded-2xl bg-red-50 p-3 text-sm font-medium text-red-800 dark:bg-red-500/10 dark:text-red-200" role="alert">
          <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
          {assessment.flag === "high" ? t("heart_rate.flag_high") : t("heart_rate.flag_low")}
        </p>
      )}
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {sex === "male" || sex === "female"
          ? t("heart_rate.bands_source", { group: assessment.group })
          : t("heart_rate.bands_source_nosex", { group: assessment.group })}
      </p>
      <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-950 dark:bg-emerald-500/10 dark:text-emerald-100">
        {t("heart_rate.applied", { bpm })}{" "}
        <button className="font-semibold underline underline-offset-4" onClick={onClear} type="button">
          {t("heart_rate.clear")}
        </button>
      </div>
    </div>
  );
}

function EffortRecap({
  bpm,
  age,
  sex,
  weightKg,
  maxHeartRate,
  zones,
  onClear,
}: {
  bpm: number;
  age: number;
  sex: Sex;
  weightKg: number | null;
  maxHeartRate: number;
  zones: readonly CheckZone[];
  onClear: () => void;
}) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const { zone, percentOfMax } = assessEffort(bpm, maxHeartRate, zones);
  const current = zones[zone];
  const textKey = zone < 0 ? "below" : zone >= zones.length ? "above" : zones[zone].key;
  const title = current ? current.name : zone < 0 ? t("heart_rate.effort_below_title") : t("heart_rate.effort_above_title");
  const badgeColor = current ? current.barColor : zone < 0 ? "bg-gray-400" : "bg-red-700";
  // Calories: with the weight, and for a pulse high enough to be an effort (a missing weight and a light effort differ)
  const kcal = weightKg !== null && bpm >= KCAL_MIN_BPM ? keytelKcalPerMinute(bpm, weightKg, age, sex) : null;
  // The bar goes from the first zone to the maximum, plus a little above
  const start = zones[0]?.minHR ?? 0;
  const end = maxHeartRate * 1.05;
  const percent = ((bpm - start) / (end - start)) * 100;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-2xl font-black text-gray-900 dark:text-white">{t("heart_rate.effort_result", { bpm })}</p>
        <span className={cn("rounded-full px-3 py-1 text-sm font-bold text-white", badgeColor)}>{title}</span>
      </div>
      <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">{t("heart_rate.effort_percent", { percent: percentOfMax })}</p>

      <div className="pt-8" dir="ltr">
        <div className="relative">
          <Marker label={t("heart_rate.you_are_here")} percent={percent} />
          <div className="flex h-3 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
            {zones.map((candidate, index) => (
              <div
                className={cn("h-full", candidate.barColor, index === zone ? "opacity-100" : "opacity-40")}
                key={candidate.key}
                style={{ width: `${((candidate.maxHR - candidate.minHR) / (end - start)) * 100}%` }}
              />
            ))}
          </div>
        </div>
        <div className="mt-1 flex justify-between text-[10px] tabular-nums text-gray-500 dark:text-gray-400">
          <span>{start}</span>
          <span>{maxHeartRate}</span>
        </div>
      </div>

      <p className="text-sm font-medium leading-relaxed text-gray-800 dark:text-gray-100">{t(`heart_rate.effort_text.${textKey}`)}</p>
      {zone >= zones.length && (
        <p className="flex items-start gap-2 rounded-2xl bg-red-50 p-3 text-sm font-medium text-red-800 dark:bg-red-500/10 dark:text-red-200" role="alert">
          <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
          {t("heart_rate.effort_text.above")}
        </p>
      )}
      <p className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-200">
        <Flame aria-hidden className="mt-0.5 h-4 w-4 flex-none text-orange-500" />
        {kcal !== null
          ? t("heart_rate.kcal_rate", {
              kcal: kcal.toLocaleString(locale, { maximumFractionDigits: 1 }),
              weight: weightKg!,
              total: Math.round(kcal * 30),
            })
          : bpm < KCAL_MIN_BPM
            ? t("heart_rate.kcal_too_light")
            : t("heart_rate.kcal_need_weight")}
      </p>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {t("heart_rate.effort_note")}{" "}
        <button className="font-semibold underline underline-offset-4" onClick={onClear} type="button">
          {t("heart_rate.clear_effort")}
        </button>
      </p>
    </div>
  );
}

/**
 * "Measure your pulse": at rest (where it stands for the age and sex, and the Karvonen zones) or right after an effort
 * (the zone it is in, the calories at that pace), with the recap right after the measurement.
 */
export function HeartCheck({
  age,
  sex,
  weightKg,
  maxHeartRate,
  zones,
  rest,
  effort,
  isValidRest,
  onRest,
  onEffort,
}: {
  age: number;
  sex: Sex;
  weightKg: number | null;
  maxHeartRate: number;
  zones: readonly CheckZone[];
  rest: number | null;
  effort: number | null;
  isValidRest: (bpm: number) => boolean;
  onRest: (bpm: number | null) => void;
  onEffort: (bpm: number | null) => void;
}) {
  const t = useI18n();
  const [kind, setKind] = useState<PulseKind>("rest");
  const [measuredAt, setMeasuredAt] = useState<number | null>(null);
  const recapRef = useRef<HTMLDivElement>(null);
  const value = kind === "rest" ? rest : effort;

  // A measurement (camera or taps) just ended: show its recap, below the buttons
  useEffect(() => {
    if (measuredAt !== null) recapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [measuredAt]);

  return (
    <section aria-labelledby="pulse-title" className="rounded-3xl bg-white p-4 shadow-xl dark:bg-gray-800 sm:p-8">
      <div className="flex items-start gap-3">
        <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400">
          <HeartPulse aria-hidden className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white sm:text-2xl" id="pulse-title">
            {t("heart_rate.title")}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-300">{t("heart_rate.subtitle")}</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-gray-100 p-1 dark:bg-gray-900" role="tablist">
        {(["rest", "effort"] as const).map((option) => (
          <button
            aria-selected={kind === option}
            className={cn(
              "min-h-11 rounded-xl text-sm font-bold transition",
              kind === option ? "bg-red-600 text-white shadow" : "text-gray-600 dark:text-gray-300",
            )}
            key={option}
            onClick={() => setKind(option)}
            role="tab"
            type="button"
          >
            {option === "rest" ? t("heart_rate.mode_rest") : t("heart_rate.mode_effort")}
          </button>
        ))}
      </div>

      <div className="mt-4">
        <PulseMeasure
          isValid={kind === "rest" ? isValidRest : (bpm) => bpm >= 40 && bpm <= 230}
          key={kind}
          kind={kind}
          onChange={(bpm, measured) => {
            (kind === "rest" ? onRest : onEffort)(bpm);
            if (measured) setMeasuredAt(Date.now());
          }}
          value={value}
        />
      </div>
      <p className="mt-4 text-xs leading-relaxed text-gray-500 dark:text-gray-400">{t("heart_rate.disclaimer")}</p>

      {/* The recap, under the measurement: brought into view when a measurement ends */}
      {value !== null && (
        <div className="mt-5 scroll-mt-24 rounded-2xl border border-gray-200 p-4 dark:border-gray-700" ref={recapRef}>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{t("heart_rate.recap_title")}</p>
          {kind === "rest" ? (
            <RestRecap age={age} bpm={value} onClear={() => onRest(null)} sex={sex} />
          ) : (
            <EffortRecap
              age={age}
              bpm={value}
              maxHeartRate={maxHeartRate}
              onClear={() => onEffort(null)}
              sex={sex}
              weightKg={weightKg}
              zones={zones}
            />
          )}
        </div>
      )}
    </section>
  );
}
