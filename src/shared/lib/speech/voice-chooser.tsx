"use client";

import { useMemo, useSyncExternalStore } from "react";
import { Play } from "lucide-react";

import { voiceId } from "./voice-ranking";
import { voiceLabels } from "./voice-label";
import { useVoiceChoice } from "./use-voice-choice";
import { isAppleMobileBrowser } from "./apple-device";

import { cn } from "@/shared/lib/utils";
import { useNativePlatform } from "@/shared/lib/native/use-native-app";

/** Texts of the chooser, from the feature that shows it (each feature owns its strings). */
export interface VoiceChooserLabels {
  label: string;
  listen: string;
  /** Short sentence spoken by "listen", in the page language. */
  sample: string;
  /** Where iOS downloads better voices (shown on iPhone and iPad only). */
  iosHint: string;
  premium: string;
  enhanced: string;
  /** "{name} (recommandée)" for the best voice. */
  recommended(name: string): string;
}

interface VoiceChooserProps {
  id: string;
  /** Speech language of the page ("fr-FR"). */
  language: string;
  /** App locale, for the region names of the voices. */
  locale: string;
  labels: VoiceChooserLabels;
  className?: string;
}

const subscribe = () => () => undefined;

/**
 * The voice of the spoken cues: the installed voices of the page language (best first, the first one marked as
 * recommended), a button to hear the selected one, and on iOS where to download a better one. Remembered per device and
 * per language. Nothing at all when the device has no voice for the language (the cues then stay as they were).
 */
export function VoiceChooser({ id, language, locale, labels, className }: VoiceChooserProps) {
  const { voices, selectedId, select, preview } = useVoiceChoice(language);
  const iosApp = useNativePlatform() === "ios";
  const iosBrowser = useSyncExternalStore(subscribe, isAppleMobileBrowser, () => false);
  const names = useMemo(
    () => voiceLabels(voices, { language, locale, premium: labels.premium, enhanced: labels.enhanced }),
    [voices, language, locale, labels.premium, labels.enhanced],
  );

  if (voices.length === 0) return null;
  const hintId = `${id}-hint`;
  const showHint = iosApp || iosBrowser;

  return (
    <div className={cn("py-3", className)}>
      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200" htmlFor={id}>
        {labels.label}
      </label>
      {/* On a phone the select gets the whole width, so the recommended voice's name is not cut */}
      <div className="mt-2 flex flex-col items-start gap-2 sm:flex-row sm:items-center">
        <select
          aria-describedby={showHint ? hintId : undefined}
          className={cn(
            "min-h-12 w-full min-w-0 truncate rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none",
            "focus:border-amber-500 focus:ring-2 focus:ring-amber-500/30 sm:w-auto sm:flex-1 dark:border-slate-600 dark:bg-slate-900 dark:text-white",
          )}
          id={id}
          onChange={(event) => select(event.target.value)}
          value={selectedId ?? ""}
        >
          {voices.map((voice, index) => (
            <option key={voiceId(voice)} value={voiceId(voice)}>
              {index === 0 ? labels.recommended(names[index]) : names[index]}
            </option>
          ))}
        </select>
        <button
          className={cn(
            "inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-800",
            "transition hover:border-amber-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500",
            "dark:border-slate-600 dark:text-slate-100",
          )}
          onClick={() => preview(labels.sample)}
          type="button"
        >
          <Play aria-hidden className="h-4 w-4 fill-current" />
          {labels.listen}
        </button>
      </div>
      {showHint && (
        <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400" id={hintId}>
          {labels.iosHint}
        </p>
      )}
    </div>
  );
}
