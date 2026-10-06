import { useRouter } from "next/navigation";
import { Play, Repeat2, Trash2 } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";
import { ExerciseAttributeNameEnum, ExerciseAttributeValueEnum } from "@prisma/client";

import { useWorkoutSessionService } from "@/shared/lib/workout-session/use-workout-session.service";
import { useWorkoutFeedback } from "@/shared/hooks/use-workout-feedback";
import { paths } from "@/shared/constants/paths";
import { useWorkoutSessionStore } from "@/features/workout-session/model/workout-session.store";
import { useWorkoutSessions } from "@/features/workout-session/model/use-workout-sessions";
import { useWorkoutBuilderStore } from "@/features/workout-builder/model/workout-builder.store";
import { isPilatesWorkout, isPilatesZone, musclesKeptFor, pilatesLevelOf } from "@/features/workout-builder/model/pilates-builder";
import { formatDuration, NO_VALUE } from "@/features/running/model/format";
import { getHiitController } from "@/features/hiit/service/hiit-controller";
import { hiitRepeatHref } from "@/features/hiit/hiit-paths";
import { getExerciseAttributesValueOf, getPrimaryMuscle, getAttributeValue } from "@/entities/exercise/shared/muscles";
import { useExerciseName } from "@/entities/exercise/hooks/use-exercise-i18n";
import { Link } from "@/components/ui/link";
import { Button } from "@/components/ui/button";

const BADGE_COLORS = [
  "bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-900 dark:text-amber-100 dark:border-amber-800",
  "bg-green-100 text-green-700 border-green-300 dark:bg-green-900 dark:text-green-100 dark:border-green-800",
  "bg-red-100 text-red-700 border-red-300 dark:bg-red-900 dark:text-red-300 dark:border-red-700",
  "bg-purple-100 text-purple-700 border-purple-300 dark:bg-purple-900 dark:text-purple-100 dark:border-purple-800",
  "bg-orange-100 text-orange-700 border-orange-300 dark:bg-orange-900 dark:text-orange-100 dark:border-orange-800",
  "bg-pink-100 text-pink-700 border-pink-300 dark:bg-pink-900 dark:text-pink-100 dark:border-pink-800",
];

// The HIIT timer saves its sessions with a "hiit-" id, kept as the primary key by the server, so the prefix survives the sync
const isHiitSession = (id: string) => id.startsWith("hiit-");

/** Active time saved by the HIIT timer ("12:30"), null when the session holds no usable duration. */
function hiitDurationLabel(durationSeconds: number | undefined): string | null {
  if (typeof durationSeconds !== "number" || !(durationSeconds > 0)) return null;
  const label = formatDuration(durationSeconds * 1000);
  return label === NO_VALUE ? null : label;
}

export function WorkoutSessionList() {
  const locale = useCurrentLocale();
  const nameOf = useExerciseName();
  const t = useI18n();
  const router = useRouter();
  const loadFromSession = useWorkoutBuilderStore((s) => s.loadFromSession);
  const { remove } = useWorkoutSessionService();
  const feedback = useWorkoutFeedback();

  const { data: sessions = [], refetch } = useWorkoutSessions();
  const activeSession = sessions.find((s) => s.status === "active");
  const runningSessionId = useWorkoutSessionStore((state) => state.session?.id ?? null);
  const quitWorkout = useWorkoutSessionStore((state) => state.quitWorkout);

  /** Deletes a session; the one in progress is abandoned too, so the workout bar and the builder let it go. */
  const handleDelete = async (id: string, inProgress = false) => {
    const confirmed = window.confirm(inProgress ? t("workout_timer.quit_confirm") : t("workout_builder.confirm_delete"));

    if (!confirmed) return;

    try {
      feedback.onDelete();
      await remove(id);
      if (inProgress && runningSessionId === id) quitWorkout();
      // Its HIIT history entry goes too: the summary and "repeat" of a deleted session must not come back
      if (isHiitSession(id)) getHiitController().forgetSession(id);
      refetch();
    } catch (error) {
      console.error("Error deleting session:", error);
      alert("Error deleting session");
    }
  };

  const handleRepeat = (id: string) => {
    feedback.onNextExercise();
    const sessionToCopy = sessions.find((s) => s.id === id);
    if (!sessionToCopy) return;

    // A HIIT session is a timer protocol, not a strength workout: the builder would get an empty or meaningless plan.
    // The HIIT setup opens with that session's settings when this device still has them, else with the last ones
    if (isHiitSession(sessionToCopy.id)) {
      router.push(hiitRepeatHref(locale, sessionToCopy.id));
      return;
    }

    const allEquipment = Array.from(
      new Set(
        sessionToCopy.exercises.flatMap((ex) => getExerciseAttributesValueOf(ex, ExerciseAttributeNameEnum.EQUIPMENT)).filter(Boolean),
      ),
    );

    // Utilise les muscles stockés dans la session, sinon fallback sur les muscles primaires des exercices
    const allMuscles =
      sessionToCopy.muscles && sessionToCopy.muscles.length > 0
        ? sessionToCopy.muscles
        : Array.from(
            new Set(
              sessionToCopy.exercises
                .flatMap((ex) => getExerciseAttributesValueOf(ex, ExerciseAttributeNameEnum.PRIMARY_MUSCLE))
                .filter(Boolean),
            ),
          );

    // A Pilates workout comes back in the Pilates mode, at the level of its hardest move
    const slugs = sessionToCopy.exercises.map((ex) => (ex as { slugEn?: string | null }).slugEn);
    const pilates = isPilatesWorkout(slugs.map((slugEn) => ({ slugEn })));

    // Every exercise comes back: in the group of its primary muscle (added when the session did not list it), or in
    // the first group when it has none. A move with several primary muscles (Pilates moves) goes to one the session
    // was built for, else, for Pilates, to one of its zones
    const groups = new Map(
      allMuscles.map((muscle) => [
        muscle,
        [] as Array<(typeof sessionToCopy.exercises)[number] & { workoutSessionId: string; exerciseId: string }>,
      ]),
    );
    for (const ex of sessionToCopy.exercises) {
      const primaries = getExerciseAttributesValueOf(ex, ExerciseAttributeNameEnum.PRIMARY_MUSCLE) as ExerciseAttributeValueEnum[];
      const primaryMuscle = getPrimaryMuscle(ex.attributes || []);
      const muscle =
        primaries.find((value) => allMuscles.includes(value)) ??
        (pilates ? primaries.find(isPilatesZone) : undefined) ??
        ((primaryMuscle && getAttributeValue(primaryMuscle)) || allMuscles[0]);
      if (!muscle) continue;
      if (!groups.has(muscle)) groups.set(muscle, []);
      groups.get(muscle)!.push({ ...ex, id: ex.id, workoutSessionId: sessionToCopy.id, exerciseId: ex.id, order: ex.order });
    }
    const exercisesByMuscle = [...groups].map(([muscle, exercises]) => ({ muscle, exercises }));

    const exercisesOrder = sessionToCopy.exercises.map((ex) => ex.id);

    // 5. inject in the builder and go step 3
    loadFromSession({
      equipment: allEquipment,
      // Only Pilates zones in the Pilates mode: step 2 could neither show nor remove another muscle
      muscles: pilates ? musclesKeptFor("pilates", [...groups.keys()]) : [...groups.keys()],
      exercisesByMuscle,
      exercisesOrder,
      ...(pilates && { discipline: "pilates" as const, pilatesLevel: pilatesLevelOf(slugs) }),
    });
    router.push(`${paths.workout}?fromSession=1`);
  };

  return (
    <div className="mt-10 space-y-4">
      <h2 className="mb-2 mt-5 text-xl font-bold text-slate-900 dark:text-slate-200">
        {t("workout_builder.session.history", { count: sessions.length })}
      </h2>
      {sessions.length === 0 && <div className="text-slate-500 dark:text-slate-400">{t("workout_builder.session.no_workout_yet")}</div>}
      {/* One card per session: date and actions on top, then muscles and exercises across the whole width, so a long
          list wraps on full lines instead of squeezing the names into a narrow column */}
      <ul className="space-y-3">
        {sessions.map((session) => {
          const isActive = session.status === "active";
          const isHiit = isHiitSession(session.id);
          const hiitDuration = isHiit ? hiitDurationLabel(session.duration) : null;
          // Sessions started from a program saved one muscle per exercise: each muscle is shown once
          const muscles = Array.from(new Set(session.muscles ?? []));
          return (
            <li
              className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700/60 dark:bg-slate-800/40"
              key={session.id}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="whitespace-nowrap text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {new Date(session.startedAt).toLocaleDateString(locale)}
                    </span>
                    {isHiit && (
                      // "HIIT" is the same word in every language; the duration is digits only, so no translation is needed
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-600 bg-amber-500 px-2 py-0.5 text-xs font-bold text-amber-950 dark:border-amber-400 dark:bg-amber-400">
                        HIIT
                        {hiitDuration && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums" dir="ltr">
                              {hiitDuration}
                            </span>
                          </>
                        )}
                      </span>
                    )}
                    {isActive && (
                      <span className="relative whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                        {t("commons.in_progress")}
                        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-ping rounded-full bg-emerald-500" />
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {t("workout_builder.session.start")}
                    {" : "}
                    {new Date(session.startedAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}
                    {session.endedAt && (
                      <>
                        {" · "}
                        {t("workout_builder.session.end")}
                        {" : "}
                        {new Date(session.endedAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}
                      </>
                    )}
                  </p>
                </div>
                <div className="flex flex-none items-center gap-1">
                  {!isActive && (
                    // Above the button: at the edge of a phone a side tooltip is cut off
                    <div className="tooltip tooltip-top" data-tip={t("workout_builder.session.repeat")}>
                      <Button
                        aria-label={t("workout_builder.session.repeat")}
                        className="h-11 w-11"
                        // Repeating a HIIT session opens the timer and leaves the builder's active session untouched
                        disabled={!isHiit && !!activeSession}
                        onClick={() => handleRepeat(session.id)}
                        size="icon"
                        variant="ghost"
                      >
                        <Repeat2 className="h-6 w-6 text-amber-500 dark:text-amber-400" />
                      </Button>
                    </div>
                  )}
                  {/* The session in progress can be deleted here too (it is abandoned) */}
                  <div className="tooltip tooltip-top" data-tip={t("workout_builder.session.delete")}>
                    <Button
                      aria-label={t("workout_builder.session.delete")}
                      className="h-11 w-11"
                      onClick={() => handleDelete(session.id, isActive)}
                      size="icon"
                      variant="ghost"
                    >
                      <Trash2 className="h-6 w-6 text-red-500 dark:text-red-400" />
                    </Button>
                  </div>
                </div>
              </div>
              {/* On its own line: beside the date, its long label squeezed the date and the badge on a phone */}
              {isActive && (
                <Link
                  className="mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full bg-amber-500 px-4 text-sm font-bold text-amber-950 !no-underline hover:bg-amber-400 sm:inline-flex sm:w-auto"
                  href={paths.workout}
                >
                  <Play aria-hidden className="h-4 w-4 flex-none" />
                  {t("workout_builder.session.back_to_workout")}
                </Link>
              )}
              {muscles.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {muscles.map((muscle, idx) => (
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${BADGE_COLORS[idx % BADGE_COLORS.length]}`}
                      key={muscle}
                    >
                      {t(("workout_builder.muscles." + muscle.toLowerCase()) as keyof typeof t)}
                    </span>
                  ))}
                </div>
              )}
              {session.exercises?.length > 0 && (
                <ol className="mt-3 flex flex-wrap gap-1.5">
                  {session.exercises.map((ex, idx) => (
                    <li
                      className="max-w-full break-words rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 dark:bg-slate-700/60 dark:text-slate-200"
                      // The same exercise can appear twice in one session: the index keeps the keys unique
                      key={`${ex.id}-${idx}`}
                    >
                      {nameOf(ex) || t("workout_builder.session.exercise")}
                    </li>
                  ))}
                </ol>
              )}
              {/* Why "repeat" is greyed out, written out: a touch screen shows no tooltip on a disabled button */}
              {!isActive && !isHiit && activeSession && (
                <p className="mt-2 text-xs leading-snug text-slate-500 dark:text-slate-400">
                  {t("workout_builder.session.already_have_a_active_session")}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {/* TODO: create a new workout */}
    </div>
  );
}
