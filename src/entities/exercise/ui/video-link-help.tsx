"use client";

import { HelpCircle } from "lucide-react";
import { useI18n } from "locales/client";

const STEPS = ["youtube", "adilo", "vimeo", "drive", "other", "check"] as const;

/** How to get a video's link or iframe code from the usual hosts, under the video field (admin and coach editors). */
export function VideoLinkHelp() {
  const t = useI18n();
  return (
    <details className="group rounded-lg border border-amber-400/40 bg-amber-400/5 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
        <HelpCircle aria-hidden className="h-4 w-4" />
        {t("video_help.title")}
      </summary>
      <p className="mt-2">{t("video_help.intro")}</p>
      <ul className="mt-2 list-disc space-y-1 ps-4">
        {STEPS.map((step) => (
          <li key={step}>{t(`video_help.${step}`)}</li>
        ))}
      </ul>
    </details>
  );
}
