"use client";

import { useId } from "react";
import { useI18n } from "locales/client";

import { VideoLinkHelp } from "@/entities/exercise/ui/video-link-help";

interface CoachMediaFieldsProps {
  video: string;
  onVideoChange(value: string): void;
  image: string;
  onImageChange(value: string): void;
}

/** The video (link or iframe code, with the how-to) and photo fields of a coach's exercise or program exercise. */
export function CoachMediaFields({ video, onVideoChange, image, onImageChange }: CoachMediaFieldsProps) {
  const t = useI18n();
  const id = useId();
  const field =
    "w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:italic placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300" htmlFor={`${id}-video`}>
          {t("coach_exercises.video")}
        </label>
        {/* A textarea: an iframe code is long; only its address is kept */}
        <textarea
          className={`${field} font-mono text-xs`}
          id={`${id}-video`}
          onChange={(event) => onVideoChange(event.target.value)}
          placeholder="https://adilo.bigcommand.com/watch/… · <iframe src=…></iframe>"
          rows={2}
          value={video}
        />
        <VideoLinkHelp />
      </div>
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300" htmlFor={`${id}-image`}>
          {t("coach_exercises.image")}
        </label>
        <input
          className={field}
          id={`${id}-image`}
          inputMode="url"
          onChange={(event) => onImageChange(event.target.value)}
          placeholder="https://…/photo.jpg"
          type="text"
          value={image}
        />
        <p className="text-xs text-slate-500 dark:text-slate-400">{t("coach_exercises.image_hint")}</p>
      </div>
    </div>
  );
}
