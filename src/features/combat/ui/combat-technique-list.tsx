"use client";

import { useState } from "react";
import { ChevronDown, Film, Image as ImageIcon, Play } from "lucide-react";
import { useI18n } from "locales/client";

import type { ExerciseWithAttributes } from "@/entities/exercise/types/exercise.types";

import { ExerciseVideoModal } from "@/features/workout-builder/ui/exercise-video-modal";

export interface CombatDrill {
  id: string;
  name: string;
  nameFr: string;
  nameEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  fullVideoUrl: string | null;
  fullVideoImageUrl: string | null;
}

const PREVIEW = 6;

const toExercise = (drill: CombatDrill): ExerciseWithAttributes => ({
  id: drill.id,
  name: drill.nameFr,
  nameEn: drill.nameEn,
  description: drill.description ?? "",
  descriptionEn: drill.descriptionEn,
  fullVideoUrl: drill.fullVideoUrl,
  fullVideoImageUrl: drill.fullVideoImageUrl,
  introduction: null,
  introductionEn: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  attributes: [],
});

export function CombatTechniqueList({ drills }: { drills: CombatDrill[] }) {
  const t = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState<CombatDrill | null>(null);
  const visible = expanded ? drills : drills.slice(0, PREVIEW);

  return (
    <div className="p-3 sm:p-4">
      <ul className="grid gap-2 sm:grid-cols-2">
        {visible.map((drill) => {
          const isGif = /\.gif(\?.*)?$/i.test(drill.fullVideoImageUrl ?? "");
          return (
            <li key={drill.id}>
              <button
                className="flex w-full items-center gap-3 rounded-xl bg-slate-50 p-2 text-left transition-colors hover:bg-amber-500/10 dark:bg-slate-700/60 dark:hover:bg-slate-600"
                onClick={() => setOpen(drill)}
                type="button"
              >
                <span className="relative h-12 w-12 flex-none overflow-hidden rounded-lg bg-amber-500/20">
                  {drill.fullVideoImageUrl ? (
                    // Plain img: GIFs must animate and the file may live on any host
                    <img alt="" className="h-full w-full object-cover" loading="lazy" src={drill.fullVideoImageUrl} />
                  ) : (
                    <Play className="absolute inset-0 m-auto h-5 w-5 text-amber-600 dark:text-amber-300" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-slate-900 dark:text-white">{drill.name}</span>
                  <span className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                    {drill.fullVideoUrl ? (
                      <>
                        <Film className="h-3 w-3" /> {t("combat.with_video")}
                      </>
                    ) : isGif ? (
                      <>
                        <ImageIcon className="h-3 w-3" /> {t("combat.with_gif")}
                      </>
                    ) : (
                      t("combat.no_video")
                    )}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {drills.length > PREVIEW && (
        <button
          className="mt-3 flex w-full items-center justify-center gap-1 text-sm font-semibold text-amber-600 dark:text-amber-400"
          onClick={() => setExpanded((v) => !v)}
          type="button"
        >
          {expanded ? t("combat.show_less") : t("combat.show_all")}
          <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
        </button>
      )}
      {open && <ExerciseVideoModal exercise={toExercise(open)} onOpenChange={(v) => !v && setOpen(null)} open />}
    </div>
  );
}
