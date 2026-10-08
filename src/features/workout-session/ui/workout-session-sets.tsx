"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Check, Play, ArrowRight, Trophy as TrophyIcon, Plus, Hourglass } from "lucide-react";
import { useI18n } from "locales/client";
import confetti from "canvas-confetti";
import TrophyImg from "@public/images/trophy.png";

import { FavoriteExerciseButton } from "../../workout-builder/ui/favorite-exercise-button";
import { WorkoutSessionSet } from "./workout-session-set";

import { cn } from "@/shared/lib/utils";
import { useWorkoutFeedback } from "@/shared/hooks/use-workout-feedback";
import { useWorkoutSession } from "@/features/workout-session/model/use-workout-session";
import { useSyncWorkoutSessions } from "@/features/workout-session/model/use-sync-workout-sessions";
import { ExerciseVideoModal } from "@/features/workout-builder/ui/exercise-video-modal";
import { useSyncFavoriteExercises } from "@/features/workout-builder/hooks/use-sync-favorite-exercises";
import { ExerciseThumbnail } from "@/entities/exercise/ui/exercise-thumbnail";
import { useExerciseName } from "@/entities/exercise/hooks/use-exercise-i18n";
import { Button } from "@/components/ui/button";

export function WorkoutSessionSets({
  showCongrats,
  onCongrats,
  isWorkoutActive,
}: {
  showCongrats: boolean;
  onCongrats: VoidFunction;
  isWorkoutActive: boolean;
}) {
  const t = useI18n();
  const router = useRouter();
  const nameOf = useExerciseName();
  const { currentExerciseIndex, session, addSet, updateSet, removeSet, finishSet, goToNextExercise, goToExercise, completeWorkout } =
    useWorkoutSession();
  const exerciseDetailsMap = Object.fromEntries(session?.exercises.map((ex) => [ex.id, ex]) || []);
  const [videoModal, setVideoModal] = useState<{ open: boolean; exerciseId?: string }>({ open: false });
  const { syncSessions } = useSyncWorkoutSessions();
  const prevExerciseIndexRef = useRef<number>(currentExerciseIndex);
  const { syncFavoriteExercises } = useSyncFavoriteExercises();
  const feedback = useWorkoutFeedback();

  // auto-scroll to current exercise when index changes (but not when adding sets)
  useEffect(() => {
    if (session && currentExerciseIndex >= 0 && prevExerciseIndexRef.current !== currentExerciseIndex) {
      const exerciseElement = document.getElementById(`exercise-${currentExerciseIndex}`);
      if (exerciseElement) {
        const scrollContainer = exerciseElement.closest(".overflow-auto");

        if (scrollContainer) {
          const containerRect = scrollContainer.getBoundingClientRect();
          const elementRect = exerciseElement.getBoundingClientRect();
          const offset = 10;

          const scrollTop = scrollContainer.scrollTop + elementRect.top - containerRect.top - offset;

          scrollContainer.scrollTo({
            top: scrollTop,
            behavior: "smooth",
          });
        } else {
          exerciseElement.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }
      }
      prevExerciseIndexRef.current = currentExerciseIndex;
    }
  }, [currentExerciseIndex, session]);

  if (showCongrats) {
    return (
      <div className="flex flex-col items-center justify-center py-16 h-full">
        <Image alt={t("workout_builder.session.complete") + " trophy"} className="w-56 h-56" src={TrophyImg} />
        <h2 className="text-2xl font-bold mb-2">{t("workout_builder.session.complete") + " ! 🎉"}</h2>
        <p className="text-lg text-slate-600 mb-6">{t("workout_builder.session.workout_in_progress")}</p>
        <Button onClick={() => router.push("/profile")}>{t("commons.go_to_profile")}</Button>
      </div>
    );
  }

  if (!session) {
    return <div className="text-center text-slate-500 py-12">{t("workout_builder.session.no_exercise_selected")}</div>;
  }

  const handleExerciseClick = (targetIndex: number) => {
    if (targetIndex !== currentExerciseIndex) {
      goToExercise(targetIndex);
    }
  };

  const renderStepIcon = (idx: number, allSetsCompleted: boolean) => {
    if (allSetsCompleted) {
      return <Check aria-label={t("workout_builder.session.exercise_done")} className="w-4 h-4 text-white" />;
    }
    if (idx === currentExerciseIndex) {
      return (
        <svg aria-label={t("workout_builder.session.exercise_current")} className="w-8 h-8 animate-ping text-emerald-500" fill="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="12" />
        </svg>
      );
    }

    return <Hourglass aria-label={t("workout_builder.session.exercise_current")} className="w-4 h-4 text-gray-600 dark:text-slate-900" />;
  };

  const renderStepBackground = (idx: number, allSetsCompleted: boolean) => {
    if (allSetsCompleted) {
      return "bg-green-500 border-green-500 shadow-lg shadow-green-500/30 transition-all duration-500";
    }
    if (idx === currentExerciseIndex) {
      return "bg-gray-300 border-gray-400 dark:bg-slate-500 dark:border-slate-500 transition-all duration-300";
    }
    return "bg-slate-200 border-slate-200 transition-all duration-300";
  };

  const handleAddSet = () => {
    feedback.onAddSet();
    addSet();
  };

  const handleNextExercise = () => {
    feedback.onNextExercise();
    goToNextExercise();
  };

  const handleFinishSet = (exerciseIdx: number, setIdx: number) => {
    feedback.onFinishSet();
    finishSet(exerciseIdx, setIdx);
  };

  const handleFinishSession = () => {
    feedback.onFinishWorkout();
    completeWorkout();
    syncFavoriteExercises();
    syncSessions();
    onCongrats();
    confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
  };

  return (
    <div className="w-full max-w-3xl mx-auto pb-8 px-3 sm:px-6">
      <div className="mb-6">
      </div>
      <ol className="relative border-l-2 ml-2 border-slate-200 dark:border-slate-700">
        {session.exercises.map((ex, idx) => {
          const allSetsCompleted = ex.sets.length > 0 && ex.sets.every((set) => set.completed);
          const exerciseName = nameOf(ex);

          const details = exerciseDetailsMap[ex.id];
          return (
            <li
              // scroll-mt: scrollIntoView (next exercise) stops below the status bar band of the store app
              className={`mb-8 ml-2 scroll-mt-[calc(env(safe-area-inset-top)+0.75rem)] md:ml-4 ${idx !== currentExerciseIndex ? "cursor-pointer hover:opacity-80" : ""}`}
              id={`exercise-${idx}`}
              key={ex.id}
              onClick={() => handleExerciseClick(idx)}
            >
              {/* Cercle étape */}
              <span
                className={cn(
                  "absolute -left-4 flex items-center justify-center w-8 h-8 rounded-full border-4 z-10",
                  renderStepBackground(idx, allSetsCompleted),
                )}
              >
                {renderStepIcon(idx, allSetsCompleted)}
              </span>
              {/* Image + nom de l'exercice */}
              <div className="flex items-center gap-3 ml-2 hover:opacity-80">
                {/* Every exercise has its picture, in the same box: photo, video preview or SahaFit tile */}
                <button
                  aria-label={exerciseName || ""}
                  className="group/thumb relative shrink-0 cursor-pointer rounded-xl"
                  onClick={(e) => {
                    e.stopPropagation();
                    setVideoModal({ open: true, exerciseId: ex.id });
                  }}
                  type="button"
                >
                  <ExerciseThumbnail
                    alt=""
                    className="h-16 w-24 rounded-xl border border-slate-200 dark:border-slate-700/50"
                    imageUrl={details?.fullVideoImageUrl}
                    videoUrl={details?.fullVideoUrl}
                    zoomPhoto
                  />
                  <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/25 opacity-0 transition-opacity group-hover/thumb:opacity-100">
                    <Play aria-hidden className="h-5 w-5 fill-current text-white" />
                  </span>
                </button>
                <div
                  className={cn(
                    "text-xl leading-[1.3] flex-1",
                    idx === currentExerciseIndex
                      ? "font-bold text-amber-600"
                      : "text-slate-700 dark:text-slate-300 transition-colors hover:text-amber-500",
                  )}
                >
                  <span className="text-xl leading-[1.3] flex-1">{exerciseName}</span>
                  {(details?.introduction || details?.description) && (
                    <span
                      className="flex text-xs mt-1 text-slate-500 dark:text-slate-400 underline cursor-pointer hover:text-amber-600"
                      onClick={(e) => {
                        e.stopPropagation();
                        setVideoModal({ open: true, exerciseId: ex.id });
                      }}
                    >
                      {t("workout_builder.session.see_instructions")}
                    </span>
                  )}
                </div>
              </div>
              {/* Modale vidéo */}
              {details && videoModal.open && videoModal.exerciseId === ex.id && (
                <ExerciseVideoModal
                  exercise={details}
                  onOpenChange={(open) => setVideoModal({ open, exerciseId: open ? ex.id : undefined })}
                  open={videoModal.open}
                />
              )}
              {/* Si exercice courant, afficher le détail */}
              {idx === currentExerciseIndex && (
                <div className="bg-white dark:bg-transparent rounded-xl mt-6 mb-10">
                  {/* Liste des sets */}
                  <div className="flex justify-start items-center gap-2">
                    <FavoriteExerciseButton exerciseId={ex.id} />
                  </div>
                  <div className="space-y-10 mb-8">
                    {ex.sets.map((set, setIdx) => (
                      <WorkoutSessionSet
                        key={set.id}
                        onChange={(sIdx: number, data: Partial<typeof set>) => updateSet(idx, sIdx, data)}
                        onFinish={() => handleFinishSet(idx, setIdx)}
                        onRemove={() => {
                          feedback.onDelete();
                          removeSet(idx, setIdx);
                        }}
                        set={set}
                        setIndex={setIdx}
                      />
                    ))}
                  </div>
                  {/* Actions bas de page */}
                  <div className="flex flex-col md:flex-row gap-3 w-full mt-2 px-2">
                    <Button
                      aria-label={t("workout_builder.session.add_set")}
                      className="flex-1 flex items-center justify-center gap-2 bg-green-500 hover:bg-green-600 text-white font-bold py-3 rounded-xl border border-green-600 transition-all duration-200 active:scale-95 focus:ring-2 focus:ring-green-400"
                      onClick={handleAddSet}
                    >
                      <Plus className="h-5 w-5" />
                      {t("workout_builder.session.add_set")}
                    </Button>
                    <Button
                      aria-label={t("workout_builder.session.next_exercise")}
                      className="flex-1 flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 text-white font-bold py-3 rounded-xl border border-amber-600 transition-all duration-200 active:scale-95 focus:ring-2 focus:ring-amber-400"
                      onClick={handleNextExercise}
                    >
                      <ArrowRight className="h-5 w-5 rtl:rotate-180" />
                      {t("workout_builder.session.next_exercise")}
                    </Button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {isWorkoutActive && (
        <div className="flex justify-center mt-8 mb-24">
          <Button
            aria-label={t("workout_builder.session.finish_session")}
            className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white font-bold px-8 py-3 text-lg rounded-2xl border border-green-700 transition-all duration-200 active:scale-95 focus:ring-2 focus:ring-green-400"
            onClick={handleFinishSession}
          >
            <TrophyIcon className="h-6 w-6" />
            {t("workout_builder.session.finish_session")}
          </Button>
        </div>
      )}

    </div>
  );
}
