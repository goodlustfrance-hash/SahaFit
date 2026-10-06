"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronDown, ChevronRight, Flame, Play, Wind } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";
import { ExerciseAttributeNameEnum, ProgramWeek } from "@prisma/client";

import { workoutSessionLocal } from "@/shared/lib/workout-session/workout-session.local";
import { getI18nField } from "@/shared/lib/i18n-mapper";
import { canStartSession } from "@/shared/lib/access-control";
import { WorkoutSessionSets } from "@/features/workout-session/ui/workout-session-sets";
import { WorkoutSessionHeader } from "@/features/workout-session/ui/workout-session-header";
import { useWorkoutSessionStore } from "@/features/workout-session/model/workout-session.store";
import { clearWorkoutOrigin, getWorkoutOrigin, setWorkoutOrigin } from "@/features/workout-session/model/workout-origin";
import { useWorkoutSession } from "@/features/workout-session/model/use-workout-session";
import { syncWorkoutSessionAction } from "@/features/workout-session/actions/sync-workout-sessions.action";
import { ExerciseVideoModal } from "@/features/workout-builder/ui/exercise-video-modal";
import { SessionAccessGuard } from "@/features/programs/ui/session-access-guard";
import { getSessionDescription, getSessionTitle, getSessionSlug, getProgramTitle } from "@/features/programs/lib/translations-mapper";
import { formatSuggestedSets } from "@/features/programs/lib/format-suggested-sets";
import { startProgramSession } from "@/features/programs/actions/start-program-session.action";
import { enrollInProgram } from "@/features/programs/actions/enroll-program.action";
import { completeProgramSession } from "@/features/programs/actions/complete-program-session.action";
import { exerciseBlockOf } from "@/features/program-generator/model/exercise-blocks";
import { PremiumDialog } from "@/features/billing/ui/premium-lock";
import { ProgramSessionWithExercises } from "@/entities/program-session/types/program-session.types";
import { ProgramI18nReference } from "@/entities/program/types/program.types";
import { ExerciseThumbnail } from "@/entities/exercise/ui/exercise-thumbnail";
import { ExerciseWithAttributes } from "@/entities/exercise/types/exercise.types";
import { useExerciseName } from "@/entities/exercise/hooks/use-exercise-i18n";
import { brandedToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { SessionRichSnippets } from "@/components/seo/session-rich-snippets";

interface ProgramSessionClientProps {
  program: ProgramI18nReference;
  week: ProgramWeek;
  session: ProgramSessionWithExercises;
  isAuthenticated: boolean;
}

/** Shape expected by the workout session store and by the exercise sheet (video, photos, muscles) */
const toLibraryExercise = (ex: ProgramSessionWithExercises["exercises"][number]): ExerciseWithAttributes => ({
  id: ex.exercise.id,
  name: ex.exercise.name,
  nameEn: ex.exercise.nameEn || null,
  description: ex.exercise.description || "",
  descriptionEn: ex.exercise.descriptionEn || "",
  fullVideoUrl: ex.exercise.fullVideoUrl || null,
  fullVideoImageUrl: ex.exercise.fullVideoImageUrl || null,
  introduction: null,
  introductionEn: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  attributes: ex.exercise.attributes.map((attr) => ({
    id: attr.id,
    exerciseId: ex.exercise.id,
    attributeNameId: attr.attributeNameId,
    attributeValueId: attr.attributeValueId,
    attributeName: attr.attributeName,
    attributeValue: attr.attributeValue,
  })),
});

export function ProgramSessionClient({ program, week, session, isAuthenticated }: ProgramSessionClientProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const nameOf = useExerciseName();
  const router = useRouter();
  const { startWorkout, session: workoutSession, completeWorkout, isWorkoutActive, quitWorkout } = useWorkoutSession();
  const [isLoading, setIsLoading] = useState(false);
  const [_enrollmentId, setEnrollmentId] = useState<string | null>(null);
  const [sessionProgressId, setSessionProgressId] = useState<string | null>(null);
  const [showCongrats, setShowCongrats] = useState(false);
  const [hasStartedWorkout, setHasStartedWorkout] = useState(false);
  const [openExercise, setOpenExercise] = useState<ExerciseWithAttributes | null>(null);
  // Premium program without Premium, a coach without a free seat, a coach to accept first (or blocked by the member):
  // said instead of starting the session
  const [locked, setLocked] = useState<"premium" | "coach_full" | "needs_consent" | "blocked" | null>(null);
  const [coachName, setCoachName] = useState<string | null>(null);

  const programTitle = getProgramTitle(program, locale);
  const programSessionTitle = getSessionTitle(session, locale);
  const programSessionDescription = getSessionDescription(session, locale);
  const programSlug = getSessionSlug(program, locale);
  const sessionSlug = getSessionSlug(session, locale);

  // Access control context
  const accessContext = {
    isAuthenticated,
  };

  /** `acceptCoach`: the member accepted the coach in the consent card (a coach's program joined by link). */
  const handleStartWorkout = async (acceptCoach = false) => {
    if (!canStartSession(accessContext)) return;

    setIsLoading(true);
    try {
      // Ensure user is enrolled
      const joined = await enrollInProgram(program.id, { acceptCoach });
      if (!joined.enrollment) {
        setCoachName(joined.coachName);
        setLocked(joined.locked === "coach_full" || joined.locked === "needs_consent" || joined.locked === "blocked" ? joined.locked : "premium");
        return;
      }
      setLocked(null);
      const { enrollment } = joined;
      setEnrollmentId(enrollment.id);

      // Start or resume session
      const started = await startProgramSession(enrollment.id, session.id);
      if (!started.sessionProgress) {
        setLocked("premium");
        return;
      }
      const { sessionProgress } = started;
      setSessionProgressId(sessionProgress.id);

      // Convert program exercises to workout format
      const exercises = session.exercises.map((ex) => toLibraryExercise(ex));
      const orders = session.exercises.map((ex) => ex.order);

      // Extract equipment and muscles from session exercises
      // Each value once: the session history shows these muscles as badges
      const equipment = Array.from(
        new Set(
          session.exercises.flatMap((ex) =>
            ex.exercise.attributes
              .filter((attr) => attr.attributeName === ExerciseAttributeNameEnum.EQUIPMENT)
              .map((attr) => attr.attributeValue),
          ),
        ),
      );

      const muscles = Array.from(
        new Set(
          session.exercises.flatMap((ex) =>
            ex.exercise.attributes
              .filter((attr) => attr.attributeName === ExerciseAttributeNameEnum.PRIMARY_MUSCLE)
              .map((attr) => attr.attributeValue),
          ),
        ),
      );

      // Convert suggestedSets to workout format
      const exercisesWithSets = exercises.map((exercise, idx) => {
        const programExercise = session.exercises[idx];
        const suggestedSets = programExercise?.suggestedSets || [];

        const workoutSets = suggestedSets.map((suggestedSet, setIndex) => ({
          id: `${exercise.id}-set-${setIndex + 1}`,
          setIndex,
          types: suggestedSet.types || [],
          valuesInt: suggestedSet.valuesInt || [],
          valuesSec: suggestedSet.valuesSec || [],
          units: suggestedSet.units || [],
          completed: false,
        }));

        return {
          ...exercise,
          order: orders[idx],
          sets:
            workoutSets.length > 0
              ? workoutSets
              : [
                  {
                    id: `${exercise.id}-set-1`,
                    setIndex: 0,
                    types: ["REPS"],
                    valuesInt: [],
                    valuesSec: [],
                    units: [],
                    completed: false,
                  },
                ],
        };
      });

      // The session could not be stored on the device: the workout did not start, since nothing of it would be kept
      if (!startWorkout(exercisesWithSets, equipment, muscles)) {
        brandedToast({ title: t("workout_builder.session.storage_full"), variant: "error" });
        return;
      }
      // The "Resume" bar comes back here, and this page picks the workout up again after a visit elsewhere
      const workout = useWorkoutSessionStore.getState().session;
      if (workout) {
        setWorkoutOrigin({
          workoutId: workout.id,
          href: window.location.pathname,
          programSessionId: session.id,
          sessionProgressId: sessionProgress.id,
        });
      }
      setHasStartedWorkout(true);
    } catch (error) {
      console.error("Failed to start session:", error);
      alert(t("programs.error_starting_session"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleCompleteSession = async () => {
    if (!workoutSession || !sessionProgressId) return;

    try {
      // Complete the workout
      completeWorkout();
      clearWorkoutOrigin();

      // Upload this workout first, so that the session can point to it: server actions run one at a time, and the
      // background upload would otherwise send older waiting workouts before it. A failed upload is retried later by the
      // synchronizer; the session is completed anyway.
      let workoutId = workoutSession.id;
      const finished = workoutSessionLocal.getById(workoutSession.id);
      if (finished && finished.status !== "synced") {
        const uploaded = await syncWorkoutSessionAction({ session: { ...finished, status: "synced" } }).catch(() => null);
        const saved = uploaded?.data?.data;
        if (saved) {
          workoutSessionLocal.markSynced(finished.id, saved.id, finished);
          workoutId = saved.id;
        }
      }

      // Save to database and mark session as complete
      const { isCompleted, nextWeek, nextSession } = await completeProgramSession(sessionProgressId, workoutId);

      setShowCongrats(true);

      if (isCompleted) {
        router.push(`/programs/${programSlug}?completed=true&refresh=${Date.now()}`);
      } else {
        router.push(`/programs/${programSlug}?week=${nextWeek}&session=${nextSession}&refresh=${Date.now()}`);
      }
    } catch (error) {
      console.error("Failed to complete session:", error);
      brandedToast({ title: t("coach_exercises.error_generic"), variant: "error" });
    }
  };

  const handleQuitWorkout = () => {
    clearWorkoutOrigin();
    quitWorkout();
    setHasStartedWorkout(false);
  };

  // Back on this page with this session's workout still running (the "Resume" bar, a reload): it goes on, and its end
  // completes the program session
  useEffect(() => {
    const origin = isWorkoutActive ? getWorkoutOrigin(workoutSession?.id) : null;
    if (origin?.programSessionId !== session.id) return;
    setSessionProgressId(origin.sessionProgressId);
    setHasStartedWorkout(true);
  }, [isWorkoutActive, workoutSession?.id, session.id]);

  // Show workout interface if user has started the workout
  if (hasStartedWorkout && isWorkoutActive && workoutSession) {
    return (
      <div className="w-full max-w-6xl mx-auto">
        <WorkoutSessionHeader onQuitWorkout={handleQuitWorkout} />
        <WorkoutSessionSets isWorkoutActive={isWorkoutActive} onCongrats={handleCompleteSession} showCongrats={showCongrats} />
      </div>
    );
  }

  const totalSets = session.exercises.reduce((total, ex) => total + ex.suggestedSets.length, 0);

  // Generated sessions share their warm-up and cool-down: they are set apart so that each session shows its own work
  type SessionExercise = ProgramSessionWithExercises["exercises"][number];
  const blockOf = (exercise: SessionExercise) => exerciseBlockOf(exercise.instructions);
  const warmUp = session.exercises.filter((exercise) => blockOf(exercise) === "warmup");
  const mainWork = session.exercises.filter((exercise) => blockOf(exercise) === "main");
  const coolDown = session.exercises.filter((exercise) => blockOf(exercise) === "cooldown");

  const renderExercise = (exercise: SessionExercise, number: number) => {
    const exerciseName = nameOf(exercise.exercise);
    // The note in the page language (generated programs have six), else English, else French (Arabic has no column)
    const note = getI18nField(exercise, "instructions", locale) || exercise.instructionsEn || exercise.instructions;
    return (
      <button
        className="flex w-full items-center gap-2.5 rounded-lg bg-gray-50 p-3 text-left sm:gap-3 transition-colors hover:bg-amber-500/10 dark:bg-gray-700 dark:hover:bg-gray-600 sm:p-4"
        key={exercise.id}
        onClick={() => setOpenExercise(toLibraryExercise(exercise))}
        type="button"
      >
        <div className="relative h-12 w-12 flex-none overflow-hidden rounded-lg sm:h-14 sm:w-14">
          <ExerciseThumbnail alt="" className="h-full w-full" imageUrl={exercise.exercise.fullVideoImageUrl} videoUrl={exercise.exercise.fullVideoUrl} />
          <span className="absolute inset-0 flex items-center justify-center bg-black/25">
            <Play className="h-5 w-5 fill-white text-white drop-shadow" />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-medium text-gray-900 dark:text-white">
            <span className="mr-1 text-amber-600 dark:text-amber-400">{number}.</span>
            {exerciseName}
          </h3>
          {note && <p className="mt-0.5 line-clamp-2 text-xs text-gray-500 dark:text-gray-400">{note}</p>}
        </div>
        {/* Narrow on phones, the caption on two lines: the exercise name keeps the width */}
        <div className="max-w-[5.5rem] flex-none text-right sm:max-w-none">
          <span className="block text-base font-bold text-amber-600 dark:text-amber-400">
            {formatSuggestedSets(exercise.suggestedSets) ?? exercise.suggestedSets.length}
          </span>
          <span className="block text-[11px] leading-tight text-gray-500 dark:text-gray-400 sm:text-xs">
            {exercise.suggestedSets.some((set) => set.types.includes("TIME"))
              ? t("programs.set", { count: exercise.suggestedSets.length })
              : t("program_generator.sets_reps")}
          </span>
        </div>
        <ChevronRight className="h-5 w-5 flex-none text-gray-400 rtl:rotate-180" />
      </button>
    );
  };

  // Use access guard to handle authentication and premium restrictions
  return (
    <SessionAccessGuard
      context={accessContext}
      programSlug={programSlug}
      sessionDescription={programSessionDescription}
      sessionSlug={sessionSlug}
      sessionTitle={programSessionTitle}
    >
      <div className="flex min-h-[70vh] flex-col">
        {/* Header */}
        {/* Dark text on the gold: white on it does not reach a readable contrast */}
        <div className="bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] text-amber-950 p-4 rtl:bg-gradient-to-l">
          <div className="flex items-center gap-4 mb-2">
            <Button
              aria-label={t("commons.go_back")}
              className="text-amber-950 hover:bg-black/10"
              onClick={() => router.push(`/programs/${programSlug}`)}
              size="icon"
              variant="ghost"
            >
              <ArrowLeft className="rtl:rotate-180" size={20} />
            </Button>
            <div className="flex-1">
              <p className="text-sm opacity-90">
                {programTitle} - {t("programs.week")} {week.weekNumber}
              </p>
              <h1 className="text-xl font-bold">{programSessionTitle}</h1>
            </div>
          </div>
        </div>

        {/* Session preview content */}
        <main className="flex-1 bg-gray-50 dark:bg-gray-900 p-2 md:p-6">
          <div className="max-w-4xl mx-auto">
            <article className="bg-white dark:bg-gray-800 rounded-lg p-2 sm:p-6 mb-6">
              {/* Session info */}
              <header className="flex items-center justify-between mb-6 flex-col text-center">
                <div className="mt-5 sm:mt-0 flex flex-col gap-2">
                  <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{programSessionTitle}</h1>
                  <SessionRichSnippets
                    duration={session.estimatedMinutes || Math.round(session.exercises.length * 3)}
                    exerciseCount={session.exercises.length}
                    totalSets={totalSets}
                  />
                </div>
                {programSessionDescription && <p className="text-gray-600 dark:text-gray-400 mt-2">{programSessionDescription}</p>}
              </header>

              {/* Exercise list: the work of the day first to the eye, warm-up and cool-down folded around it */}
              <section className="space-y-4 mb-8">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{t("programs.exercises_in_session")}</h2>
                {warmUp.length > 0 && (
                  <details className="group rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
                    <summary className="flex cursor-pointer list-none items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
                      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-orange-500/15 text-orange-500">
                        <Flame aria-hidden className="h-5 w-5" />
                      </span>
                      <span className="flex-1 font-semibold text-gray-900 dark:text-white">{t("programs.block_warmup")}</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">
                        {warmUp.length} {t("programs.exercises")}
                      </span>
                      <ChevronDown aria-hidden className="h-5 w-5 flex-none text-gray-400 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="grid gap-2 px-2 pb-2">{warmUp.map((exercise, index) => renderExercise(exercise, index + 1))}</div>
                  </details>
                )}
                <div>
                  {(warmUp.length > 0 || coolDown.length > 0) && (
                    <h3 className="mb-2 flex items-center gap-2 text-base font-bold text-amber-600 dark:text-amber-400">
                      {t("programs.block_main")}
                      <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
                        · {mainWork.length} {t("programs.exercises")}
                      </span>
                    </h3>
                  )}
                  <div className="grid gap-3">{mainWork.map((exercise, index) => renderExercise(exercise, index + 1))}</div>
                </div>
                {coolDown.length > 0 && (
                  <details className="group rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
                    <summary className="flex cursor-pointer list-none items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
                      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-sky-500/15 text-sky-500">
                        <Wind aria-hidden className="h-5 w-5" />
                      </span>
                      <span className="flex-1 font-semibold text-gray-900 dark:text-white">{t("programs.block_cooldown")}</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">
                        {coolDown.length} {t("programs.exercises")}
                      </span>
                      <ChevronDown aria-hidden className="h-5 w-5 flex-none text-gray-400 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="grid gap-2 px-2 pb-2">{coolDown.map((exercise, index) => renderExercise(exercise, index + 1))}</div>
                  </details>
                )}
              </section>

              {/* Start workout button */}
              <footer className="flex justify-center">
                <Button
                  className="bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] hover:from-[#f59e0b]/80 hover:to-[#fbbf24]/80 text-amber-950 px-8 py-4 text-lg font-bold rounded-xl flex items-center gap-3"
                  disabled={isLoading}
                  onClick={() => handleStartWorkout()}
                >
                  {isLoading ? (
                    <>
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                      {t("programs.starting_session")}
                    </>
                  ) : (
                    <>
                      <Play size={20} />
                      {t("programs.start_session")}
                    </>
                  )}
                </Button>
              </footer>

              {openExercise && (
                <ExerciseVideoModal exercise={openExercise} onOpenChange={(open) => !open && setOpenExercise(null)} open />
              )}
            </article>
          </div>
        </main>
      </div>
      <PremiumDialog feature="programs" onOpenChange={(open) => setLocked(open ? "premium" : null)} open={locked === "premium"} />
      {(locked === "coach_full" || locked === "blocked") && (
        <p className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-2xl bg-slate-900 p-4 text-center text-sm font-semibold text-white shadow-xl" role="alert">
          {locked === "blocked" ? t("coach_tools.blocked_join") : t("billing.lock.coach_full")}
        </p>
      )}
      {/* A coach's program joined by link: the same yes as on an invitation, before the coach sees anything */}
      {locked === "needs_consent" && (
        <div
          aria-labelledby="coach-consent-title"
          className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-2xl border border-amber-400/60 bg-white p-4 shadow-xl dark:bg-slate-900"
          role="dialog"
        >
          <p className="font-bold text-slate-900 dark:text-white" id="coach-consent-title">
            {t("coach_tools.invitation_text", { name: coachName ?? "", title: programTitle })}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {t("coach_tools.invitation_consent", { name: coachName ?? "" })}
          </p>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button onClick={() => setLocked(null)} size="small" type="button" variant="outline">
              {t("coach_tools.invitation_decline")}
            </Button>
            <Button disabled={isLoading} onClick={() => handleStartWorkout(true)} size="small" type="button">
              {t("coach_tools.invitation_accept")}
            </Button>
          </div>
        </div>
      )}
    </SessionAccessGuard>
  );
}
