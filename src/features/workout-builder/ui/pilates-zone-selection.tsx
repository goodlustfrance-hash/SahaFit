"use client";

import Image from "next/image";
import { Check, Sparkles } from "lucide-react";
import { useI18n } from "locales/client";
import { ExerciseAttributeValueEnum } from "@prisma/client";

import { PILATES_ZONES, PILATES_ZONE_PICTURES } from "../model/pilates-builder";

import type { PilatesZone } from "../model/pilates-builder";

import { cn } from "@/shared/lib/utils";
import { useWorkoutFeedback } from "@/shared/hooks/use-workout-feedback";

interface PilatesZoneSelectionProps {
  selectedMuscles: ExerciseAttributeValueEnum[];
  onToggleMuscle: (muscle: ExerciseAttributeValueEnum) => void;
}

const ZONE_KEYS: Record<PilatesZone, "abdominals" | "obliques" | "back" | "glutes" | "hamstrings" | "hip_flexor"> = {
  [ExerciseAttributeValueEnum.ABDOMINALS]: "abdominals",
  [ExerciseAttributeValueEnum.OBLIQUES]: "obliques",
  [ExerciseAttributeValueEnum.BACK]: "back",
  [ExerciseAttributeValueEnum.GLUTES]: "glutes",
  [ExerciseAttributeValueEnum.HAMSTRINGS]: "hamstrings",
  [ExerciseAttributeValueEnum.HIP_FLEXOR]: "hip_flexor",
};

/** Step 2 of the builder in Pilates mode: the zones a Pilates class works, each with the picture of one of its moves. */
export function PilatesZoneSelection({ selectedMuscles, onToggleMuscle }: PilatesZoneSelectionProps) {
  const t = useI18n();
  const { onTap } = useWorkoutFeedback();
  const allChosen = PILATES_ZONES.every((zone) => selectedMuscles.includes(zone));

  // The whole body: every zone, or none when they are all chosen already
  const toggleAll = () => {
    onTap();
    for (const zone of PILATES_ZONES) {
      if (allChosen || !selectedMuscles.includes(zone)) onToggleMuscle(zone);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-center text-sm text-slate-600 dark:text-slate-300">{t("pilates.builder.zones_hint")}</p>

      <button
        aria-pressed={allChosen}
        className={cn(
          "mx-auto flex min-h-11 items-center gap-2 rounded-full border px-5 text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500",
          allChosen
            ? "border-amber-400 bg-gradient-to-r from-amber-300 to-orange-500 text-amber-950 shadow-md shadow-amber-500/30 rtl:bg-gradient-to-l"
            : "border-amber-300 bg-white text-amber-700 hover:bg-amber-50 dark:border-amber-400/40 dark:bg-white/5 dark:text-amber-300",
        )}
        onClick={toggleAll}
        type="button"
      >
        <Sparkles aria-hidden className="h-4 w-4" />
        {t("pilates.builder.whole_body")}
      </button>

      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
        {PILATES_ZONES.map((zone, index) => {
          const key = ZONE_KEYS[zone];
          const selected = selectedMuscles.includes(zone);
          return (
            <li className="animate-fade-in-up" key={zone} style={{ animationDelay: `${index * 50}ms`, animationFillMode: "both" }}>
              <button
                aria-pressed={selected}
                className={cn(
                  "group relative flex h-full w-full flex-col overflow-hidden rounded-3xl border bg-white text-start shadow-sm transition duration-200 ease-out hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]",
                  "dark:bg-gradient-to-br dark:from-[#1f1a14] dark:to-[#121110] rtl:dark:bg-gradient-to-bl",
                  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500",
                  selected
                    ? "border-amber-400 shadow-[0_18px_40px_-20px_rgba(245,158,11,0.75)] ring-2 ring-amber-400/50 dark:border-amber-400"
                    : "border-slate-200 hover:border-amber-300 dark:border-white/10 dark:hover:border-amber-400/40",
                )}
                onClick={() => {
                  onTap();
                  onToggleMuscle(zone);
                }}
                type="button"
              >
                <span className="relative block aspect-[4/3] w-full overflow-hidden bg-amber-50">
                  <Image alt="" className="object-cover transition-transform duration-300 group-hover:scale-105" fill sizes="(min-width: 640px) 33vw, 50vw" src={PILATES_ZONE_PICTURES[zone]} />
                </span>
                {selected && (
                  <span className="absolute end-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-amber-950 shadow-md">
                    <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                )}
                <span className="block p-3">
                  <span className={cn("block text-sm font-bold leading-tight sm:text-base", selected ? "text-amber-700 dark:text-amber-300" : "text-slate-900 dark:text-white")}>
                    {t(`pilates.builder.zones.${key}.title`)}
                  </span>
                  <span className="mt-1 block text-xs leading-snug text-slate-600 dark:text-slate-300">{t(`pilates.builder.zones.${key}.text`)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
