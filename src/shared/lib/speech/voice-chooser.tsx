"use client";

import { useMemo, useSyncExternalStore } from "react";
import { Play } from "lucide-react";

import { voiceId } from "./voice-ranking";
import { voiceLabels } from "./voice-label";
import { useVoiceChoice } from "./use-voice-choice";
import { hasNativeSpeech } from "./speech";
import { isAppleMobileBrowser } from "./apple-device";

import { cn } from "@/shared/lib/utils";
import { useIsGalaxyStoreBuild, useNativePlatform } from "@/shared/lib/native/use-native-app";

/** Texts of the chooser, from the feature that shows it (each feature owns its strings). */
export interface VoiceChooserLabels {
  label: string;
  listen: string;
  /** Short sentence spoken by "listen", in the page language. */
  sample: string;
  /** Where iOS downloads better voices (shown on iPhone and iPad only). */
  iosHint: string;
  /** How to install Google's voices on Android (shown in the Android app, whose engine they are). */
  androidHint: string;
  /**
   * The same advice without naming any store or brand: where the phone's own text-to-speech settings are. Shown instead
   * of androidHint in the Galaxy Store build, which must not send members to another store nor name Samsung (Samsung
   * rules 1.3.7 and 3.2.3).
   */
  androidSettingsHint: string;
  /** Shown when the sample could not be said ("listen" gave nothing). */
  previewFailed: string;
  premium: string;
  enhanced: string;
  /** "{name} (recommandée)" for the best voice. */
  recommended(name: string): string;
  /** The Android app's voices: "{language} – voix {number}", "{language} – voix par défaut", "{name} (en ligne)". */
  numbered(language: string, number: number): string;
  standard(language: string): string;
  online(name: string): string;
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

const hintClass = "mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400";

/**
 * The voice of the spoken cues: the installed voices of the page language (best first, the first one marked as
 * recommended), a button to hear the selected one, and on iOS where to download a better one. Remembered per device and
 * per language. In the store apps the list is the phone's own engine's ("Écouter" speaks through it); the Android app
 * says how to install Google's voices (the Galaxy Store build only where the phone's speech settings are), also when the
 * phone has none for the language yet or no working engine at all (it cannot list any). Elsewhere nothing at all when
 * the device has no voice for the language (the cues then stay as they were). A sample that could not be said is
 * reported under the list.
 */
export function VoiceChooser({ id, language, locale, labels, className }: VoiceChooserProps) {
  const { voices, listed, listingFailed, selectedId, select, preview, previewFailed } = useVoiceChoice(language);
  const platform = useNativePlatform();
  const iosApp = platform === "ios";
  const iosBrowser = useSyncExternalStore(subscribe, isAppleMobileBrowser, () => false);
  // The Android app built with the speech plugin (an older build has no speech at all: no chooser, no hint)
  const androidApp = useSyncExternalStore(subscribe, hasNativeSpeech, () => false) && platform === "android";
  const androidHint = useIsGalaxyStoreBuild() ? labels.androidSettingsHint : labels.androidHint;
  const { premium, enhanced, numbered, standard, online } = labels;
  const names = useMemo(
    () => voiceLabels(voices, { language, locale, premium, enhanced, android: { numbered, standard, online } }),
    // The label functions are new at each render of the feature: their words follow the locale
    [voices, language, locale, premium, enhanced],
  );

  const hintId = `${id}-hint`;
  if (voices.length === 0) {
    // Not while the engine's first answer is awaited
    if (!androidApp || !(listed || listingFailed)) return null;
    return (
      <div className={cn("py-3", className)}>
        <p className={hintClass} id={hintId}>
          {androidHint}
        </p>
      </div>
    );
  }
  const hint = iosApp || iosBrowser ? labels.iosHint : androidApp ? androidHint : null;
  const showHint = hint !== null;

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
      {/* Present from the start, so screen readers announce the failure when it appears */}
      <div role="status">
        {previewFailed && (
          <p className="mt-2 text-xs font-medium leading-relaxed text-rose-600 dark:text-rose-400">{labels.previewFailed}</p>
        )}
      </div>
      {showHint && (
        <p className={hintClass} id={hintId}>
          {hint}
        </p>
      )}
    </div>
  );
}
