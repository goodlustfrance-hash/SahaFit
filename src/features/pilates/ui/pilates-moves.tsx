"use client";

import { useState } from "react";
import { ChevronDown, Film, Play } from "lucide-react";
import { useI18n } from "locales/client";

import type { ExerciseWithAttributes } from "@/entities/exercise/types/exercise.types";
import type { PilatesFocus, PilatesLevel } from "../model/pilates-moves";

import { cn } from "@/shared/lib/utils";
import { ExerciseVideoModal } from "@/features/workout-builder/ui/exercise-video-modal";
import { ExerciseThumbnail } from "@/entities/exercise/ui/exercise-thumbnail";

/** A Pilates move as the page shows it: its exercise row (texts, picture, video) and its level and focus. */
export interface PilatesMoveItem {
  id: string;
  level: PilatesLevel;
  focus: PilatesFocus;
  /** Name in the page language */
  name: string;
  nameFr: string;
  nameEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  fullVideoUrl: string | null;
  fullVideoImageUrl: string | null;
}

const toExercise = (move: PilatesMoveItem): ExerciseWithAttributes => ({
  id: move.id,
  name: move.nameFr,
  nameEn: move.nameEn,
  description: move.description ?? "",
  descriptionEn: move.descriptionEn,
  fullVideoUrl: move.fullVideoUrl,
  fullVideoImageUrl: move.fullVideoImageUrl,
  introduction: null,
  introductionEn: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  attributes: [],
});

/** Moves shown per level before "See all the moves" */
const PREVIEW = 6;

function useMoveTexts() {
  const t = useI18n();
  const levels: Record<PilatesLevel, string> = {
    beginner: t("fitness_profile.level_beginner"),
    intermediate: t("fitness_profile.level_intermediate"),
    advanced: t("fitness_profile.level_advanced"),
  };
  const focuses: Record<PilatesFocus, string> = {
    breathing: t("pilates.focus.breathing"),
    core: t("pilates.focus.core"),
    back: t("pilates.focus.back"),
    hips: t("pilates.focus.hips"),
    mobility: t("pilates.focus.mobility"),
    strength: t("pilates.focus.strength"),
  };
  return { t, levels, focuses };
}

const levelBadge: Record<PilatesLevel, string> = {
  beginner: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100",
  intermediate: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100",
  advanced: "bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-100",
};

/**
 * The moves that have a video, as a grid of video cards: a tap opens the move (its video, then its instructions). Only
 * the YouTube preview image loads before the tap.
 */
export function PilatesVideoGrid({ moves }: { moves: PilatesMoveItem[] }) {
  const { t, levels } = useMoveTexts();
  const [open, setOpen] = useState<PilatesMoveItem | null>(null);

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {moves.map((move) => (
          <li key={move.id}>
            <button
              aria-label={t("pilates.play", { name: move.name })}
              className="group block w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-start transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:border-slate-700 dark:bg-slate-800/60"
              onClick={() => setOpen(move)}
              type="button"
            >
              <span className="relative block aspect-video bg-[#141210]">
                {/* The preview image of the video, else SahaFit's drawing of the move */}
                <ExerciseThumbnail alt="" className="h-full w-full" fallbackImageUrl={move.fullVideoImageUrl} imageUrl={null} videoUrl={move.fullVideoUrl} />
                <span className="absolute inset-0 bg-black/10 transition-colors group-hover:bg-black/25" />
                <span className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-amber-500 text-amber-950 shadow-lg transition-transform group-hover:scale-105">
                  {/* "Play" points right in every language, Arabic included */}
                  <Play aria-hidden className="h-5 w-5 translate-x-0.5 fill-current" />
                </span>
              </span>
              <span className="block p-2.5">
                <span className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 dark:text-white">{move.name}</span>
                <span className={cn("mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold", levelBadge[move.level])}>
                  {levels[move.level]}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open && <ExerciseVideoModal exercise={toExercise(open)} onOpenChange={(value) => !value && setOpen(null)} open />}
    </>
  );
}

/** Every move, one block per level: its picture, its name, what it works and whether it has a video. */
export function PilatesMoveLevels({ groups }: { groups: Array<{ level: PilatesLevel; moves: PilatesMoveItem[] }> }) {
  const { t, levels, focuses } = useMoveTexts();
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState<PilatesMoveItem | null>(null);
  const hidden = groups.some((group) => group.moves.length > PREVIEW);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-3 lg:items-start">
        {groups.map(({ level, moves }) => (
          <section
            aria-labelledby={`pilates-level-${level}`}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/60"
            key={level}
          >
            <h3 className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700" id={`pilates-level-${level}`}>
              <span className="text-lg font-black text-slate-900 dark:text-white">{levels[level]}</span>
              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", levelBadge[level])}>
                {t("pilates.stats.moves", { count: moves.length })}
              </span>
            </h3>
            <ul className="grid grid-cols-1 gap-2 p-3">
              {(expanded ? moves : moves.slice(0, PREVIEW)).map((move) => (
                <li key={move.id}>
                  <button
                    className="flex w-full items-center gap-3 rounded-xl bg-slate-50 p-2 text-start transition-colors hover:bg-amber-500/10 dark:bg-slate-700/60 dark:hover:bg-slate-600"
                    onClick={() => setOpen(move)}
                    type="button"
                  >
                    {/* 4:3 like the drawings, so the whole position shows */}
                    <ExerciseThumbnail alt="" className="h-12 w-16 rounded-lg" imageUrl={move.fullVideoImageUrl} videoUrl={move.fullVideoUrl} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 font-semibold leading-snug text-slate-900 dark:text-white">{move.name}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>{focuses[move.focus]}</span>
                        <span aria-hidden>·</span>
                        {move.fullVideoUrl ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
                            <Film aria-hidden className="h-3 w-3" /> {t("pilates.with_video")}
                          </span>
                        ) : (
                          <span>{t("pilates.picture_only")}</span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {hidden && (
        <button
          aria-expanded={expanded}
          className="mx-auto flex min-h-11 items-center justify-center gap-1 rounded-full border border-amber-500/60 px-5 text-sm font-semibold text-amber-700 transition-colors hover:bg-amber-500/10 dark:text-amber-300"
          onClick={() => setExpanded((value) => !value)}
          type="button"
        >
          {expanded ? t("pilates.show_less") : t("pilates.show_all")}
          <ChevronDown aria-hidden className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")} />
        </button>
      )}
      {open && <ExerciseVideoModal exercise={toExercise(open)} onOpenChange={(value) => !value && setOpen(null)} open />}
    </div>
  );
}
