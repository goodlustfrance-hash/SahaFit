import type { TFunction } from "locales/client";

const KNOWN = ["NOT_ALLOWED", "INVALID_VIDEO_URL", "INVALID_IMAGE_URL"] as const;

/** The message of a coach exercise action's error code (anything else: a generic retry message). */
export function coachExerciseError(t: TFunction, code: string | undefined): string {
  const known = KNOWN.find((value) => value === code);
  return known ? t(`coach_exercises.error_${known}`) : t("coach_exercises.error_generic");
}
