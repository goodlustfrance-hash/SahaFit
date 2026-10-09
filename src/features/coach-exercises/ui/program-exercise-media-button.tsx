"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Film } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { updateProgramExerciseMediaAction } from "../model/coach-exercise.action";
import { CoachMediaFields } from "./coach-media-fields";
import { coachExerciseError } from "./coach-error";

interface ProgramExerciseMediaButtonProps {
  programSessionExerciseId: string;
  videoUrl: string | null;
  imageUrl: string | null;
}

/** "Ma vidéo" on an exercise of the program editor: the owner's video and photo shown to their students instead of ours. */
export function ProgramExerciseMediaButton({ programSessionExerciseId, videoUrl, imageUrl }: ProgramExerciseMediaButtonProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [video, setVideo] = useState(videoUrl ?? "");
  const [image, setImage] = useState(imageUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasOwnMedia = Boolean(videoUrl || imageUrl);

  const save = async (nextVideo: string, nextImage: string) => {
    setSaving(true);
    setError(null);
    const result = await updateProgramExerciseMediaAction({ programSessionExerciseId, video: nextVideo, imageUrl: nextImage }).catch(
      () => null,
    );
    setSaving(false);
    if (result?.data) {
      setOpen(false);
      router.refresh();
    } else {
      setError(coachExerciseError(t, locale, result?.serverError));
    }
  };

  return (
    <>
      <button
        className={`btn btn-sm ${hasOwnMedia ? "btn-primary" : "btn-ghost"}`}
        onClick={() => setOpen(true)}
        title={t("coach_exercises.media_title")}
        type="button"
      >
        <Film aria-hidden className="h-4 w-4" />
        <span className="hidden sm:inline">{hasOwnMedia ? t("coach_exercises.media_set") : t("coach_exercises.media_button")}</span>
      </button>
      {open && (
        <div className="modal modal-open">
          <div className="modal-box max-w-xl space-y-4">
            <div>
              <h3 className="text-lg font-bold">{t("coach_exercises.media_title")}</h3>
              <p className="text-sm text-base-content/70">{t("coach_exercises.media_hint")}</p>
            </div>
            <CoachMediaFields image={image} onImageChange={setImage} onVideoChange={setVideo} video={video} />
            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300" role="alert">
                {error}
              </p>
            )}
            <div className="modal-action flex-wrap gap-2">
              {hasOwnMedia && (
                <button className="btn btn-ghost btn-sm" disabled={saving} onClick={() => save("", "")} type="button">
                  {t("coach_exercises.clear")}
                </button>
              )}
              <button className="btn btn-ghost btn-sm" onClick={() => setOpen(false)} type="button">
                {t("coach_exercises.cancel")}
              </button>
              <button className="btn btn-primary btn-sm" disabled={saving} onClick={() => save(video, image)} type="button">
                {saving ? t("coach_exercises.saving") : t("coach_exercises.save")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
