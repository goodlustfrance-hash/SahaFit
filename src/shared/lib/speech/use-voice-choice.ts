"use client";

import { useCallback, useEffect, useState } from "react";

import { voiceId } from "./voice-ranking";
import { onVoicesChanged, rankedVoices, rememberVoice, speak, voiceInUse } from "./speech";

/** Chrome and Android fill the list a moment after the page loads, and not every browser sends "voiceschanged". */
const RETRY_MS = 250;
const MAX_RETRIES = 12;

export interface VoiceChoice {
  /** Installed voices for the language, best first (empty: no voice, or not known yet). */
  voices: SpeechSynthesisVoice[];
  /** Id of the voice the cues will use. */
  selectedId: string | null;
  select(voiceId: string): void;
  /** Says the text with the selected voice; call it from the user's tap (iOS). */
  preview(text: string): void;
}

/** The voices of the language and this device's choice among them, kept up to date when the browser's list changes. */
export function useVoiceChoice(language: string): VoiceChoice {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let retries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      const ranked = rankedVoices(language);
      if (ranked === null) {
        if (retries++ < MAX_RETRIES) timer = setTimeout(refresh, RETRY_MS);
        return;
      }
      const chosen = voiceInUse(ranked, language);
      setVoices(ranked);
      setSelectedId(chosen ? voiceId(chosen) : null);
    };
    refresh();
    const unsubscribe = onVoicesChanged(refresh);
    // Offline the device's voices come first (the network ones say nothing): the recommended voice follows the connection
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    return () => {
      unsubscribe();
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [language]);

  const select = useCallback(
    (id: string) => {
      setSelectedId(id);
      rememberVoice(language, id);
    },
    [language],
  );

  // The announcements resolve the voice the same way (saved choice, else the best): the sample is what a cue sounds like
  const preview = useCallback((text: string) => void speak(text, language), [language]);

  return { voices, selectedId, select, preview };
}
