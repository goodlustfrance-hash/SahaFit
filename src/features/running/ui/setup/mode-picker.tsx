"use client";

import { Footprints, Gauge, Route, Target, Timer, Zap } from "lucide-react";
import { useI18n } from "locales/client";

import { RUN_MODES } from "./setup-model";
import { legendClass } from "../styles";

import type { LucideIcon } from "lucide-react";
import type { RunMode } from "../../model/types";

import { cn } from "@/shared/lib/utils";

const ICONS: Record<RunMode, LucideIcon> = {
  free: Route,
  distance_goal: Target,
  duration_goal: Timer,
  intervals: Zap,
  treadmill: Gauge,
};

interface ModePickerProps {
  value: RunMode;
  onChange(mode: RunMode): void;
}

/** The five kinds of run. The treadmill (no GPS) is set apart: full width, dashed, with its own badge. */
export function ModePicker({ value, onChange }: ModePickerProps) {
  const t = useI18n();
  const labels: Record<RunMode, { title: string; hint: string }> = {
    free: { title: t("running.modes.free"), hint: t("running.modes.free_hint") },
    distance_goal: { title: t("running.modes.distance_goal"), hint: t("running.modes.distance_goal_hint") },
    duration_goal: { title: t("running.modes.duration_goal"), hint: t("running.modes.duration_goal_hint") },
    intervals: { title: t("running.modes.intervals"), hint: t("running.modes.intervals_hint") },
    treadmill: { title: t("running.modes.treadmill"), hint: t("running.modes.treadmill_hint") },
  };

  return (
    <fieldset>
      <legend className={legendClass}>{t("running.setup.mode_legend")}</legend>
      <div className="grid grid-cols-2 gap-3" role="radiogroup">
        {RUN_MODES.map((mode) => {
          const Icon = ICONS[mode];
          const selected = value === mode;
          const treadmill = mode === "treadmill";
          return (
            <button
              aria-checked={selected}
              className={cn(
                "group relative flex min-h-[5.5rem] flex-col items-start gap-1 rounded-2xl border-2 p-3 text-start transition-colors",
                "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500",
                treadmill && "col-span-2 border-dashed",
                selected
                  ? "border-amber-500 bg-amber-500/10 dark:bg-amber-500/15"
                  : "border-slate-200 bg-white hover:border-amber-400 dark:border-slate-700 dark:bg-slate-800/60",
              )}
              key={mode}
              onClick={() => onChange(mode)}
              role="radio"
              type="button"
            >
              <span className="flex w-full items-center gap-2">
                <span
                  className={cn(
                    "flex h-9 w-9 flex-none items-center justify-center rounded-full",
                    selected ? "bg-amber-500 text-amber-950" : "bg-slate-100 text-amber-600 dark:bg-slate-700 dark:text-amber-400",
                  )}
                >
                  <Icon aria-hidden className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1 font-bold leading-tight text-slate-900 dark:text-white">{labels[mode].title}</span>
                {treadmill && (
                  <span className="flex flex-none items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-300 dark:bg-black">
                    <Footprints aria-hidden className="h-3 w-3" />
                    {t("running.modes.no_gps_badge")}
                  </span>
                )}
              </span>
              <span className="text-xs leading-snug text-slate-600 dark:text-slate-300">{labels[mode].hint}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
