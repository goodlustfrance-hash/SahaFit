"use client";

import Image from "next/image";
import { Check } from "lucide-react";
import { useI18n } from "locales/client";

import { pilatesSlugsUpTo } from "../model/pilates-builder";

import type { PilatesLevel } from "@/features/pilates/model/pilates-moves";

import { cn } from "@/shared/lib/utils";
import { useWorkoutFeedback } from "@/shared/hooks/use-workout-feedback";
import { PILATES_LEVELS } from "@/features/pilates/model/pilates-moves";

interface PilatesChoiceProps {
  selected: boolean;
  level: PilatesLevel;
  onToggle: () => void;
  onLevel: (level: PilatesLevel) => void;
}

/**
 * Step 1 of the builder: Pilates on a mat, in place of equipment. Once chosen, the member picks a level: the workout
 * only gets the moves of that level and of the levels below it.
 */
export function PilatesChoice({ selected, level, onToggle, onLevel }: PilatesChoiceProps) {
  const t = useI18n();
  const { onTap } = useWorkoutFeedback();
  const levelLabels: Record<PilatesLevel, string> = {
    beginner: t("fitness_profile.level_beginner"),
    intermediate: t("fitness_profile.level_intermediate"),
    advanced: t("fitness_profile.level_advanced"),
  };

  return (
    <div className="space-y-3">
      <button
        aria-pressed={selected}
        className={cn(
          "group relative isolate flex min-h-[132px] w-full items-center overflow-hidden rounded-3xl border p-4 text-start transition duration-200 ease-out sm:min-h-[168px] sm:p-6",
          "hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500",
          selected
            ? "border-amber-400 shadow-[0_18px_40px_-20px_rgba(245,158,11,0.75)] ring-2 ring-amber-400/50"
            : "border-slate-200 hover:border-amber-300 dark:border-white/10 dark:hover:border-amber-400/40",
        )}
        onClick={() => {
          onTap();
          onToggle();
        }}
        type="button"
      >
        <Image
          alt=""
          className="-z-10 object-cover object-center transition-transform duration-500 group-hover:scale-105 sm:-scale-x-100 sm:group-hover:-scale-x-105 sm:rtl:scale-x-100 sm:rtl:group-hover:scale-x-105"
          fill
          sizes="(min-width: 1024px) 1100px, 100vw"
          src="/images/pilates/cover.webp"
        />
        {/* A plain dark veil on phones (the text spans the whole card there), dark from the start side above, where the
            picture is mirrored so the person is on the free side: the white text keeps its contrast on any picture */}
        <span
          aria-hidden
          className="absolute inset-0 -z-10 bg-[#0c0a09]/75 sm:bg-transparent sm:bg-gradient-to-r sm:from-[#0c0a09]/90 sm:via-[#0c0a09]/70 sm:to-[#0c0a09]/20 sm:rtl:bg-gradient-to-l"
        />

        {selected && (
          <span className="absolute end-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-amber-950 shadow-md">
            <Check aria-hidden className="h-4 w-4" strokeWidth={3} />
          </span>
        )}

        <span className="max-w-md pe-8 text-white">
          <span className="inline-block rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-amber-950 rtl:tracking-normal">
            {t("pilates.builder.card_badge")}
          </span>
          <span className="mt-2 block text-xl font-black leading-tight sm:text-2xl">{t("pilates.builder.card_title")}</span>
          <span className="mt-1 block text-sm leading-snug text-white/85 sm:text-base">{t("pilates.builder.card_text")}</span>
        </span>
      </button>

      {selected && (
        <div className="animate-fade-in-up rounded-3xl border border-amber-300/70 bg-amber-50/70 p-3 dark:border-amber-400/30 dark:bg-amber-400/5 sm:p-4">
          <p className="text-sm font-bold text-slate-900 dark:text-white" id="pilates-level-label">
            {t("pilates.builder.level_label")}
          </p>
          <div aria-labelledby="pilates-level-label" className="mt-2 grid grid-cols-3 gap-2" role="group">
            {PILATES_LEVELS.map((value) => {
              const checked = value === level;
              return (
                <button
                  aria-pressed={checked}
                  className={cn(
                    "min-h-11 rounded-2xl border px-1 text-[13px] font-bold leading-tight transition sm:px-2 sm:text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500",
                    checked
                      ? "border-amber-400 bg-gradient-to-br from-amber-300 to-orange-500 text-amber-950 shadow-md shadow-amber-500/30"
                      : "border-slate-200 bg-white text-slate-700 hover:border-amber-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-200",
                  )}
                  key={value}
                  onClick={() => {
                    onTap();
                    onLevel(value);
                  }}
                  type="button"
                >
                  {levelLabels[value]}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{t("pilates.builder.level_moves", { count: pilatesSlugsUpTo(level).length })}</p>
        </div>
      )}
    </div>
  );
}
