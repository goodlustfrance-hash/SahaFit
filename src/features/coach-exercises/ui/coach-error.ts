import type { TFunction } from "locales/client";

import { objectionableCodeOf, objectionableMessage } from "@/features/coach/model/objectionable-text-messages";

const KNOWN = ["NOT_ALLOWED", "INVALID_VIDEO_URL", "INVALID_IMAGE_URL"] as const;

/** The message of a coach exercise action's error code (anything else: a generic retry message). */
export function coachExerciseError(t: TFunction, locale: string, code: string | undefined): string {
  // Refused by the word filter: its sentence lives outside the locale files (objectionable-text-messages.ts)
  const refusal = objectionableCodeOf(code);
  if (refusal) return objectionableMessage(refusal, locale);
  const known = KNOWN.find((value) => value === code);
  return known ? t(`coach_exercises.error_${known}`) : t("coach_exercises.error_generic");
}
