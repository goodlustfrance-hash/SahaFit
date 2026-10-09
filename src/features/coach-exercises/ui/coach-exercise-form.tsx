"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { createCoachExerciseAction } from "../model/coach-exercise.action";
import { CoachMediaFields } from "./coach-media-fields";
import { coachExerciseError } from "./coach-error";

import type { ExerciseWithAttributes } from "@/features/admin/programs/types/program.types";

/**
 * "Créer mon exercice" in the program editor's exercise picker: name, instructions, video and photo. The new exercise
 * is handed back, selected at once to be added to the session.
 */
export function CoachExerciseForm({ onCreated }: { onCreated(exercise: ExerciseWithAttributes): void }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [video, setVideo] = useState("");
  const [image, setImage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <button
        className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-amber-400 px-4 py-3 text-sm font-bold text-amber-700 hover:bg-amber-400/10 dark:text-amber-300"
        onClick={() => setOpen(true)}
        type="button"
      >
        <Plus aria-hidden className="h-4 w-4" />
        {t("coach_exercises.create_open")}
      </button>
    );
  }

  const submit = async () => {
    setSaving(true);
    setError(null);
    const result = await createCoachExerciseAction({ name, description, video, imageUrl: image }).catch(() => null);
    setSaving(false);
    if (result?.data) onCreated(result.data as ExerciseWithAttributes);
    else setError(coachExerciseError(t, locale, result?.serverError));
  };

  return (
    <div className="space-y-3 rounded-xl border border-amber-400/60 bg-amber-400/5 p-4">
      <div>
        <h4 className="font-bold text-slate-900 dark:text-white">{t("coach_exercises.create_title")}</h4>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t("coach_exercises.create_hint")}</p>
      </div>
      <label className="block space-y-1.5">
        <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">{t("coach_exercises.name")}</span>
        <input
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
          value={name}
        />
      </label>
      <label className="block space-y-1.5">
        <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">{t("coach_exercises.description")}</span>
        <textarea
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
          maxLength={2000}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
          value={description}
        />
      </label>
      <CoachMediaFields image={image} onImageChange={setImage} onVideoChange={setVideo} video={video} />
      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          className="rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-amber-950 hover:bg-amber-400 disabled:opacity-60"
          disabled={saving || name.trim().length < 2}
          onClick={submit}
          type="button"
        >
          {saving ? t("coach_exercises.saving") : t("coach_exercises.create")}
        </button>
        <button className="rounded-full px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300" onClick={() => setOpen(false)} type="button">
          {t("coach_exercises.cancel")}
        </button>
      </div>
    </div>
  );
}
