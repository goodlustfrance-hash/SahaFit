"use client";

import { useCallback, useEffect, useState } from "react";

import { voiceId } from "./voice-ranking";
import { nativeVoicesFailed, onVoicesChanged, rankedVoices, refreshVoices, rememberVoice, speak, voiceInUse } from "./speech";

import type { SpeechVoice } from "./speech";

/** Chrome and Android fill the list a moment after the page loads, and not every browser sends "voiceschanged". */
const RETRY_MS = 250;
const MAX_RETRIES = 12;

export interface VoiceChoice {
  /** Installed voices for the language, best first (empty: no voice, or not known yet). */
  voices: SpeechVoice[];
  /** The engine listed its voices: an empty list then means "no voice for the language". */
  listed: boolean;
  /**
   * No list will come: the app's engine refused to give one (Android without a working engine), or there was still
   * none after the retries. False while the first answers are awaited.
   */
  listingFailed: boolean;
  /** Id of the voice the cues will use. */
  selectedId: string | null;
  select(voiceId: string): void;
  /** Says the text with the selected voice; call it from the user's tap (iOS). */
  preview(text: string): void;
  /** The last sample could not be said (voice data not downloaded, engine not ready): until the next select or preview. */
  previewFailed: boolean;
}

const pageVisible = () => {
  try {
    return typeof document === "undefined" || document.visibilityState !== "hidden";
  } catch {
    return true;
  }
};

/** The voices of the language and this device's choice among them, kept up to date when the engine's list changes. */
export function useVoiceChoice(language: string): VoiceChoice {
  const [voices, setVoices] = useState<SpeechVoice[]>([]);
  const [listed, setListed] = useState(false);
  const [listingFailed, setListingFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  useEffect(() => {
    let retries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      const ranked = rankedVoices(language);
      if (ranked === null) {
        // A later list still replaces this (onVoicesChanged)
        if (nativeVoicesFailed() || retries >= MAX_RETRIES) setListingFailed(true);
        if (retries++ < MAX_RETRIES) timer = setTimeout(refresh, RETRY_MS);
        return;
      }
      const chosen = voiceInUse(ranked, language);
      setVoices(ranked);
      setListed(true);
      setListingFailed(false);
      setSelectedId(chosen ? voiceId(chosen) : null);
    };
    // The app's engine: a voice may have been installed since the list was last asked for
    refreshVoices();
    refresh();
    const unsubscribe = onVoicesChanged(refresh);
    // Back from the phone's settings (a voice downloaded there): the app's engine is asked again, and answers through
    // onVoicesChanged
    const onVisibility = () => {
      if (pageVisible()) refreshVoices();
    };
    // Offline the device's voices come first (the network ones say nothing): the recommended voice follows the connection
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      unsubscribe();
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [language]);

  const select = useCallback(
    (id: string) => {
      setSelectedId(id);
      setPreviewFailed(false);
      rememberVoice(language, id);
    },
    [language],
  );

  // The announcements resolve the voice the same way (saved choice, else the best): the sample is what a cue sounds like.
  // A failure is said (a voice listed by Android without its data downloaded says nothing, the cues beep instead)
  const preview = useCallback(
    (text: string) => {
      setPreviewFailed(false);
      const failed = () => setPreviewFailed(true);
      if (!speak(text, language, { onFailure: failed })) failed();
    },
    [language],
  );

  return { voices, listed, listingFailed, selectedId, select, preview, previewFailed };
}
