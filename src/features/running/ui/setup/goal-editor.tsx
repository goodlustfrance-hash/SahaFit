"use client";

import { useId } from "react";
import { useCurrentLocale, useI18n } from "locales/client";

import { DISTANCE_GOAL_PRESETS_M, DURATION_GOAL_PRESETS_MIN, kmText, parseDistanceGoalM, parseDurationGoalMs } from "./setup-model";
import { chipClass, hintClass, inputClass, legendClass, sectionClass } from "../styles";
import { formatKmShort } from "../format-ui";
import { formatDistance, formatDuration } from "../../model/format";

import { cn } from "@/shared/lib/utils";

interface GoalEditorProps {
  kind: "distance" | "duration";
  distanceKm: string;
  durationMin: string;
  onDistanceChange(text: string): void;
  onDurationChange(text: string): void;
}

/** Distance goal (km) or duration goal (min): presets plus a free value. An invalid value is shown, never replaced. */
export function GoalEditor({ kind, distanceKm, durationMin, onDistanceChange, onDurationChange }: GoalEditorProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const inputId = useId();
  const errorId = useId();

  if (kind === "distance") {
    const meters = parseDistanceGoalM(distanceKm);
    const presetLabel = (m: number) =>
      m === 21_097.5 ? t("running.setup.half_marathon") : m === 42_195 ? t("running.setup.marathon") : formatKmShort(m, locale);
    return (
      <section className={sectionClass}>
        <h2 className={legendClass}>{t("running.setup.distance_goal")}</h2>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {DISTANCE_GOAL_PRESETS_M.map((m) => (
            <button className={chipClass(meters === m)} key={m} onClick={() => onDistanceChange(kmText(m))} type="button">
              <span dir="ltr">{presetLabel(m)}</span>
            </button>
          ))}
        </div>
        <label className="mt-3 block text-sm font-semibold text-slate-700 dark:text-slate-200" htmlFor={inputId}>
          {t("running.setup.distance_input")}
        </label>
        <div className="mt-1 flex items-center gap-2">
          <input
            aria-describedby={errorId}
            aria-invalid={meters === null}
            className={cn(inputClass, "max-w-[10rem]", meters === null && "border-rose-500")}
            dir="ltr"
            id={inputId}
            inputMode="decimal"
            onChange={(event) => onDistanceChange(event.target.value)}
            value={distanceKm}
          />
          <span className="font-semibold text-slate-600 dark:text-slate-300">km</span>
        </div>
        <p className={cn(hintClass, "mt-2", meters === null && "font-semibold text-rose-600 dark:text-rose-400")} id={errorId}>
          {meters === null
            ? t("running.setup.distance_invalid")
            : t("running.setup.goal_distance_summary", { distance: formatDistance(meters, locale) })}
        </p>
      </section>
    );
  }

  const ms = parseDurationGoalMs(durationMin);
  return (
    <section className={sectionClass}>
      <h2 className={legendClass}>{t("running.setup.duration_goal")}</h2>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {DURATION_GOAL_PRESETS_MIN.map((minutes) => (
          <button className={chipClass(ms === minutes * 60_000)} key={minutes} onClick={() => onDurationChange(String(minutes))} type="button">
            <span dir="ltr">{t("running.units.minutes", { n: minutes })}</span>
          </button>
        ))}
      </div>
      <label className="mt-3 block text-sm font-semibold text-slate-700 dark:text-slate-200" htmlFor={inputId}>
        {t("running.setup.duration_input")}
      </label>
      <div className="mt-1 flex items-center gap-2">
        <input
          aria-describedby={errorId}
          aria-invalid={ms === null}
          className={cn(inputClass, "max-w-[10rem]", ms === null && "border-rose-500")}
          dir="ltr"
          id={inputId}
          inputMode="decimal"
          onChange={(event) => onDurationChange(event.target.value)}
          value={durationMin}
        />
        <span className="font-semibold text-slate-600 dark:text-slate-300">min</span>
      </div>
      <p className={cn(hintClass, "mt-2", ms === null && "font-semibold text-rose-600 dark:text-rose-400")} id={errorId}>
        {ms === null
          ? t("running.setup.duration_invalid")
          : t("running.setup.goal_duration_summary", { duration: formatDuration(ms) })}
      </p>
    </section>
  );
}
