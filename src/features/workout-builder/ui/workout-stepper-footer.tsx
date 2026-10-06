"use client";
import { ArrowLeft, ArrowRight, Play } from "lucide-react";
import { useI18n } from "locales/client";

import { Button } from "@/components/ui/button";

/** The brand's gold for the step forward and for starting the session */
const GOLD =
  "flex-1 w-full min-h-12 rounded-full border-0 bg-gradient-to-r from-amber-400 to-orange-500 text-amber-950 shadow-md shadow-amber-500/30 hover:brightness-105 disabled:opacity-40 disabled:shadow-none rtl:bg-gradient-to-l";

export function WorkoutBuilderFooter({
  currentStep,
  totalSteps,
  canContinue,
  onPrevious,
  onNext,
  onStartWorkout,
}: {
  currentStep: number;
  totalSteps: number;
  canContinue: boolean;
  onPrevious: VoidFunction;
  onNext: VoidFunction;
  onStartWorkout?: VoidFunction;
}) {
  const t = useI18n();
  const isFirstStep = currentStep === 1;
  const isFinalStep = currentStep === totalSteps;

  return (
    <div className="w-full sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 lg:bottom-0">
      {/* Mobile layout - vertical stack */}
      <div className="flex flex-col gap-4 px-2 sm:px-6 pb-2">
        {/* Navigation buttons */}
        <div className={`mt-4 min-h-12 flex items-center justify-between w-full p-1 border border-amber-400/25 bg-white/90 shadow-lg shadow-black/5 backdrop-blur dark:bg-[#15120f]/90 dark:shadow-black/40 ${isFinalStep ? "flex-col sm:flex-row gap-2 sm:gap-3 rounded-3xl sm:rounded-full" : "flex-row gap-3 rounded-full"}`}>
          {/* Previous button */}
          <Button className={`flex-1 rounded-full min-h-12 text-slate-700 dark:text-slate-200 ${isFinalStep ? "w-full" : ""}`} disabled={isFirstStep} onClick={onPrevious} size="default" variant="ghost">
            <div className="flex items-center gap-2">
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
              <span className="font-medium">{t("workout_builder.navigation.previous")}</span>
            </div>
          </Button>

          {/* Next/Start Workout button */}
          {isFinalStep && onStartWorkout ? (
            <Button
              className={GOLD}
              disabled={!canContinue}
              onClick={onStartWorkout}
              size="default"
              variant="default"
            >
              <div className="flex items-center justify-center gap-2">
                <Play className="h-4 w-4" />
                <span className="font-black">{t("workout_builder.navigation.start_workout")}</span>
              </div>
            </Button>
          ) : (
            <Button
              className={GOLD}
              disabled={!canContinue}
              onClick={onNext}
              size="default"
              variant="default"
            >
              <div className="flex items-center justify-center gap-2">
                <span className="font-black">{t("workout_builder.navigation.continue")}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </div>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
