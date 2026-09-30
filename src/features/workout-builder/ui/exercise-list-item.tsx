import React, { useCallback, useState } from "react";
import { Play, Shuffle, Trash2, GripVertical, Loader2, BarChart3 } from "lucide-react";
import { useI18n } from "locales/client";
import { CSS } from "@dnd-kit/utilities";
import { useSortable } from "@dnd-kit/sortable";

import { ExerciseVideoModal } from "./exercise-video-modal";

import type { ExerciseWithAttributes } from "../types";

import useBoolean from "@/shared/hooks/useBoolean";
import { ExerciseThumbnail } from "@/entities/exercise/ui/exercise-thumbnail";
import { useExerciseName } from "@/entities/exercise/hooks/use-exercise-i18n";
import { Button } from "@/components/ui/button";

const MUSCLE_CONFIGS: Record<string, string> = {
  ABDOMINALS: "bg-red-500",
  BICEPS: "bg-purple-500",
  BACK: "bg-amber-500",
  CHEST: "bg-green-500",
  SHOULDERS: "bg-orange-500",
  OBLIQUES: "bg-pink-500",
};

/**
 * Lightweight overlay shown inside DragOverlay while dragging.
 * No drag hooks, no interactivity — pure visual clone.
 */
export function ExerciseListItemOverlay({ exercise, muscle }: { exercise: ExerciseWithAttributes; muscle: string }) {
  const exerciseName = useExerciseName()(exercise);
  const muscleColor = MUSCLE_CONFIGS[muscle] || "bg-gray-500";

  return (
    <div
      className="flex items-center gap-2 sm:gap-3 p-2 sm:p-3 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-600 rounded-lg shadow-2xl shadow-amber-500/20 select-none"
      style={{ scale: "1.03", opacity: 0.95 }}
    >
      <GripVertical className="h-4 w-4 sm:h-5 sm:w-5 text-amber-400 animate-pulse" />
      <ExerciseThumbnail
        alt={exerciseName ?? ""}
        className="h-10 w-10 rounded-lg border border-slate-200 dark:border-slate-700/50 sm:h-12 sm:w-12"
        imageUrl={exercise.fullVideoImageUrl}
        videoUrl={exercise.fullVideoUrl}
        zoomPhoto
      />
      <div className={`w-4 h-4 sm:w-5 sm:h-5 rounded text-white text-[10px] sm:text-xs font-bold flex items-center justify-center shrink-0 ${muscleColor}`}>
        {muscle.charAt(0)}
      </div>
      <div className="flex-1 min-w-0">
        <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 block truncate">{exerciseName}</span>
      </div>
    </div>
  );
}

interface ExerciseListItemProps {
  exercise: ExerciseWithAttributes;
  muscle: string;
  onShuffle: (exerciseId: string, muscle: string) => void;
  onPick: (exerciseId: string) => void;
  onDelete: (exerciseId: string, muscle: string) => void;
  isShuffling?: boolean;
  isActive?: boolean;
  onShuffleFeedback?: () => void;
  onDeleteFeedback?: () => void;
}

export const ExerciseListItem = React.memo(function ExerciseListItem({
  exercise,
  muscle,
  onShuffle,
  onDelete,
  isShuffling,
  isActive,
  onShuffleFeedback,
  onDeleteFeedback,
}: Omit<ExerciseListItemProps, "onPick">) {
  const t = useI18n();
  const nameOf = useExerciseName();
  const playVideo = useBoolean();
  const [modalTab, setModalTab] = useState<"video" | "statistics">("video");

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: exercise.id,
    transition: {
      duration: 200,
      easing: "cubic-bezier(0.25, 1, 0.5, 1)",
    },
  });

  // When this item is being dragged, it becomes a ghost placeholder
  const isGhost = isDragging;

  const exerciseName = nameOf(exercise);
  const muscleColor = MUSCLE_CONFIGS[muscle] || "bg-gray-500";
  const muscleTitle = t(("workout_builder.muscles." + muscle.toLowerCase()) as keyof typeof t);

  const handleShuffle = useCallback(() => {
    onShuffleFeedback?.();
    onShuffle(exercise.id, muscle);
  }, [onShuffle, exercise.id, muscle, onShuffleFeedback]);

  const handleDelete = useCallback(() => {
    onDeleteFeedback?.();
    onDelete(exercise.id, muscle);
  }, [onDelete, exercise.id, muscle, onDeleteFeedback]);

  return (
    <div
      className={`border-b select-none transition-all duration-200 ${
        isGhost
          ? "border-dashed border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20 rounded-lg"
          : "flex items-center gap-2 sm:gap-3 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
      } p-2 sm:p-3`}
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isGhost ? 0 : 1,
        userSelect: "none",
        WebkitUserSelect: "none",
        MozUserSelect: "none",
        msUserSelect: "none",
      }}
    >
      {isGhost ? (
        <div className="h-6 sm:h-8" />
      ) : (
        <>
          <div
            className="cursor-grab active:cursor-grabbing touch-none select-none p-1.5 -m-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 active:bg-amber-100 dark:active:bg-amber-900/30 transition-colors"
            style={{ touchAction: "none" }}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4 sm:h-5 sm:w-5 text-slate-400 transition-colors group-hover:text-slate-500" />
          </div>

          {/* Every exercise has its picture, in the same box: photo, video preview or SahaFit tile */}
          <button
            aria-label={exerciseName ?? ""}
            className="group/thumb relative shrink-0 cursor-pointer rounded-lg"
            onClick={() => {
              setModalTab("video");
              playVideo.setTrue();
            }}
            type="button"
          >
            <ExerciseThumbnail
              alt=""
              className="h-10 w-10 rounded-lg border border-slate-200 dark:border-slate-700/50 sm:h-12 sm:w-12"
              imageUrl={exercise.fullVideoImageUrl}
              videoUrl={exercise.fullVideoUrl}
              zoomPhoto
            />
            <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/40 opacity-0 transition-opacity group-hover/thumb:opacity-100">
              <Play aria-hidden className="h-3 w-3 fill-current text-white" />
            </span>
          </button>

          <div
            className={`tooltip tooltip-bottom w-4 h-4 sm:w-5 sm:h-5 rounded text-white text-[10px] sm:text-xs font-bold flex items-center justify-center shrink-0 cursor-pointer ${muscleColor}`}
            data-tip={muscleTitle}
          >
            {muscle.charAt(0)}
          </div>

          <div className="flex-1 min-w-0">
            <span className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 block truncate">{exerciseName}</span>
          </div>

          <Button
            className="p-2 sm:p-2 min-h-[44px] min-w-[44px] sm:min-h-min sm:min-w-min touch-manipulation"
            disabled={isShuffling}
            onClick={handleShuffle}
            size="small"
            variant="outline"
          >
            {isShuffling ? <Loader2 className="h-4 w-4 sm:h-3.5 sm:w-3.5 animate-spin" /> : <Shuffle className="h-4 w-4 sm:h-3.5 sm:w-3.5" />}
            <span className="hidden sm:inline ml-1">{t("workout_builder.exercise.shuffle")}</span>
          </Button>

          <button
            className="p-1 sm:p-2 text-amber-600 hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300"
            onClick={() => { setModalTab("statistics"); playVideo.setTrue(); }}
          >
            <BarChart3 className="h-4 w-4" />
          </button>

          <button className="p-1 sm:p-2 text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300" onClick={handleDelete}>
            <Trash2 className="h-4 w-4" />
          </button>

          <ExerciseVideoModal defaultTab={modalTab} exercise={exercise} onOpenChange={playVideo.toggle} open={playVideo.value} />
        </>
      )}
    </div>
  );
});
