"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Play, Pause, RotateCcw, X } from "lucide-react";
import { useI18n } from "locales/client";

import { cn } from "@/shared/lib/utils";
import { paths } from "@/shared/constants/paths";
import { useWorkoutSessionStore } from "@/features/workout-session/model/workout-session.store";
import { getWorkoutOrigin } from "@/features/workout-session/model/workout-origin";
import { useWorkoutSession } from "@/features/workout-builder";
import { Timer } from "@/components/ui/timer";
import { Button } from "@/components/ui/button";

/**
 * Pages where the workout itself is displayed, the only ones where the full timer is useful: the builder (/seance,
 * where the session runs; it was /workout before) and the program sessions.
 */
export const isWorkoutPage = (pathname: string) =>
  new RegExp(`^(/[a-z]{2}(-[A-Z]{2})?)?(${paths.workout}|/workout)/?$`).test(pathname) || pathname.includes("/session/");

export function WorkoutSessionTimer() {
  const t = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const { isWorkoutActive, isTimerRunning, toggleTimer, resetTimer, quitWorkout, session } = useWorkoutSession();

  const [resetCount, setResetCount] = useState(0);

  // After a reload or a relaunch of the app, the workout in progress (kept on the device) comes back: this bar, and
  // the program session page that started it
  useEffect(() => {
    const store = useWorkoutSessionStore.getState();
    if (!store.isWorkoutActive) store.loadSessionFromLocal();
  }, []);

  const handleReset = () => {
    resetTimer();
    setResetCount((c) => c + 1);
  };

  const handleQuit = () => {
    if (window.confirm(t("workout_timer.quit_confirm"))) quitWorkout();
  };

  if (!isWorkoutActive) {
    return null;
  }

  // Elsewhere in the app: a discreet bar to come back to the session or leave it, never covering the content.
  // It sits right above the bottom navigation, which grows by the home indicator inset (iPhone, installed app).
  if (!isWorkoutPage(pathname)) {
    return (
      // On a computer (no bottom bar), a floating pill at the bottom right
      <div className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-1/2 z-40 w-full max-w-3xl -translate-x-1/2 border-t border-amber-500/40 bg-amber-500 px-3 py-2 text-amber-950 lg:bottom-4 lg:left-auto lg:right-6 lg:w-auto lg:min-w-80 lg:max-w-md lg:translate-x-0 lg:rounded-2xl lg:border lg:shadow-xl rtl:lg:left-6 rtl:lg:right-auto">
        <div className="flex items-center gap-3">
          <span className="font-mono text-sm font-bold tabular-nums">
            <Timer initialSeconds={0} isRunning={isTimerRunning} key={resetCount} />
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{t("workout_timer.in_progress")}</span>
          <button className="rounded-full bg-amber-950 px-3 py-1 text-xs font-bold text-amber-300" onClick={() => router.push(getWorkoutOrigin(session?.id)?.href ?? paths.workout)} type="button">
            {t("workout_timer.resume")}
          </button>
          <button aria-label={t("workout_timer.quit")} className="rounded-full p-1 hover:bg-amber-600" onClick={handleQuit} type="button">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed bottom-36 sm:bottom-20 left-1/2 transform -translate-x-1/2 mb-3 z-50">
      <div className="bg-white dark:bg-slate-900 rounded-full px-6 py-4 border border-slate-200 dark:border-slate-700 shadow-lg backdrop-blur-sm">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="text-xl font-mono font-bold text-slate-900 dark:text-white tracking-wider">
              <Timer initialSeconds={0} isRunning={isTimerRunning} key={resetCount} />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button
              className={cn(
                "w-12 h-12 rounded-full p-0 text-white shadow-md",
                isTimerRunning ? "bg-amber-500 hover:bg-amber-600" : "bg-emerald-500 hover:bg-emerald-600",
              )}
              onClick={toggleTimer}
            >
              {isTimerRunning ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            </Button>

            <Button
              className="w-12 h-12 rounded-full p-0 border-slate-200 text-slate-400 hover:bg-slate-200 dark:border-slate-600 hover:dark:bg-slate-700 shadow-md"
              onClick={handleReset}
              variant="outline"
            >
              <RotateCcw className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
