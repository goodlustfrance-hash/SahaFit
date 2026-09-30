import { useRouter } from "next/navigation";
import { Play, Repeat2, Trash2 } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";
import { ExerciseAttributeNameEnum } from "@prisma/client";

import { useWorkoutSessionService } from "@/shared/lib/workout-session/use-workout-session.service";
import { useWorkoutFeedback } from "@/shared/hooks/use-workout-feedback";
import { paths } from "@/shared/constants/paths";
import { useWorkoutSessions } from "@/features/workout-session/model/use-workout-sessions";
import { useWorkoutBuilderStore } from "@/features/workout-builder/model/workout-builder.store";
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

  const handleDelete = async (id: string) => {
    const confirmed = window.confirm(t("workout_builder.confirm_delete"));

    if (!confirmed) return;

    try {
      feedback.onDelete();
      await remove(id);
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

    const exercisesByMuscle = allMuscles.map((muscle) => ({
      muscle,
      exercises: sessionToCopy.exercises
        .filter((ex) => {
          const primaryMuscle = getPrimaryMuscle(ex.attributes || []);
          return primaryMuscle && getAttributeValue(primaryMuscle) === muscle;
        })
        .map((ex) => ({
          ...ex,
          id: ex.id,
          workoutSessionId: sessionToCopy.id,
          exerciseId: ex.id,
          order: ex.order,
        })),
    }));

    const exercisesOrder = sessionToCopy.exercises.map((ex) => ex.id);

    // 5. inject in the builder and go step 3
    loadFromSession({
      equipment: allEquipment,
      muscles: allMuscles,
      exercisesByMuscle,
      exercisesOrder,
    });
    router.push(`${paths.workout}?fromSession=1`);
  };

  return (
    <div className="space-y-4 mt-10">
      <h2 className="text-xl font-bold mt-5 mb-2 text-slate-900 dark:text-slate-200">
        {t("workout_builder.session.history", { count: sessions.length })}
      </h2>
      {sessions.length === 0 && <div className="text-slate-500 dark:text-slate-400">{t("workout_builder.session.no_workout_yet")}</div>}
      <ul className="divide-y divide-slate-200 dark:divide-slate-700/50">
        {sessions.map((session) => {
          const isActive = session.status === "active";
          const isHiit = isHiitSession(session.id);
          const hiitDuration = isHiit ? hiitDurationLabel(session.duration) : null;
          return (
            <li
              className="px-2 flex flex-col sm:flex-row items-start sm:items-center justify-between py-4 gap-2 sm:gap-0 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg space-x-4"
              key={session.id}
            >
              <div className="flex items-center flex-col">
                <span className="font-bold text-base tabular-nums text-slate-900 dark:text-slate-200">
                  {new Date(session.startedAt).toLocaleDateString(locale)}
                </span>
                <span className="text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                  {t("workout_builder.session.start") || "start"}
                  {" : "}
                  {new Date(session.startedAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}
                </span>
                {session.endedAt && (
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {t("workout_builder.session.end") || "end"}
                    {" : "}
                    {new Date(session.endedAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}
                  </span>
                )}
                {isHiit && (
                  // "HIIT" is the same word in every language; the duration is digits only, so no translation is needed
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-600 bg-amber-500 px-2 py-0.5 text-xs font-bold text-amber-950 dark:border-amber-400 dark:bg-amber-400">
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
                {session.muscles && session.muscles.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1 justify-center">
                    {session.muscles.map((muscle, idx) => (
                      <span
                        className={`inline-block border rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE_COLORS[idx % BADGE_COLORS.length]}`}
                        key={muscle}
                      >
                        {t(("workout_builder.muscles." + muscle.toLowerCase()) as keyof typeof t)}
                      </span>
                    ))}
                  </div>
                )}
                {session.status === "active" && (
                  <div className="relative mt-1">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-300 text-xs font-semibold">
                      {t("commons.in_progress")}
                    </span>
                    <span className="absolute top-0 right-0 w-2 h-2 bg-emerald-500 rounded-full animate-ping"></span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2 flex-1">
                {session.exercises?.map((ex, idx) => {
                  const exerciseName = nameOf(ex);
                  return (
                    <span
                      className={`inline-block border rounded-full px-1 text-xs font-semibold ${BADGE_COLORS[idx % BADGE_COLORS.length]}`}
                      // The same exercise can appear twice in one session: the index keeps the keys unique
                      key={`${ex.id}-${idx}`}
                    >
                      {exerciseName?.toUpperCase() || t("workout_builder.session.exercise")}
                    </span>
                  );
                })}
              </div>
              <div className="mt-2 flex flex-col items-center gap-1 sm:mt-0">
                <div className="flex gap-2 items-center">
                  {isActive && (
                    <Link className="w-auto flex items-center gap-2 flex-col" href={paths.workout} variant="nav">
                      <Play className="w-7 h-7 text-amber-500 dark:text-amber-400" />
                      <span className="sr-only">{t("workout_builder.session.back_to_workout")}</span>
                      <span>{t("workout_builder.session.back_to_workout")}</span>
                    </Link>
                  )}
                  {!isActive && (
                    // Above the button: at the left edge of a phone a side tooltip is cut off
                    <div className="tooltip tooltip-top" data-tip={t("workout_builder.session.repeat")}>
                      <Button
                        aria-label={t("workout_builder.session.repeat")}
                        className="w-12 h-12"
                        // Repeating a HIIT session opens the timer and leaves the builder's active session untouched
                        disabled={!isHiit && !!activeSession}
                        onClick={() => handleRepeat(session.id)}
                        size="icon"
                        variant="ghost"
                      >
                        <Repeat2 className="w-7 h-7 text-amber-500 dark:text-amber-400" />
                      </Button>
                    </div>
                  )}

                  {!isActive && (
                    <div className="tooltip" data-tip={t("workout_builder.session.delete")}>
                      <Button
                        aria-label={t("workout_builder.session.delete")}
                        onClick={() => handleDelete(session.id)}
                        size="icon"
                        variant="ghost"
                      >
                        <Trash2 className="w-7 h-7 text-red-500 dark:text-red-400" />
                      </Button>
                    </div>
                  )}
                </div>
                {/* Why "repeat" is greyed out, written out: a touch screen shows no tooltip on a disabled button */}
                {!isActive && !isHiit && activeSession && (
                  <p className="max-w-56 text-center text-xs leading-snug text-slate-500 dark:text-slate-400">
                    {t("workout_builder.session.already_have_a_active_session")}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {/* TODO: create a new workout */}
    </div>
  );
}
