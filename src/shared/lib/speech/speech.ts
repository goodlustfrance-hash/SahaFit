import { normalizeLang, pickVoice, rankVoices } from "./voice-ranking";
import { readSavedVoiceURI, saveVoiceURI, voiceStorageKey } from "./voice-preference";

/**
 * Speech synthesis of the app (running and HIIT announcements, bag rounds calls, the voice chooser's sample).
 *
 * - The voice is the one chosen on this device for the language (voice-preference.ts) when it is still installed,
 *   otherwise the best installed one (voice-ranking.ts), never the first one the browser lists.
 * - Natural delivery: rate 1 and pitch 1 unless a caller needs a faster call (the bag rounds combos).
 * - A new utterance replaces the one still being spoken (cancel, then speak): a cue is never queued behind a stale one.
 * - Chrome and Android list their voices late ("voiceschanged"); iOS lists them at once. While the list is unknown the
 *   browser speaks with its default voice for the language.
 * - primeSpeech() must run inside a user gesture: iOS only lets a page speak after a first utterance made in one.
 * - The network voices (desktop Chrome's Google voices, Edge's "Online (Natural)" ones) are the most natural but say
 *   nothing without a connection: offline the device's voices come first (and replace a saved network voice), and when
 *   a network voice fails the text is said once more with the best voice of the device (onFailure when that fails too).
 * Every browser call is guarded: a missing or broken speech engine never throws to the caller.
 */

/** App locale → speech language (its region is the one whose voices come first). */
export const SPEECH_LANGUAGES: Readonly<Record<string, string>> = {
  fr: "fr-FR",
  en: "en-US",
  es: "es-ES",
  pt: "pt-PT",
  ru: "ru-RU",
  "zh-CN": "zh-CN",
  ar: "ar-SA",
};

export function speechLanguage(locale: string | null | undefined): string {
  if (!locale) return SPEECH_LANGUAGES.fr;
  return SPEECH_LANGUAGES[locale] ?? SPEECH_LANGUAGES[locale.split("-")[0]] ?? locale;
}

export const NATURAL_RATE = 1;
export const NATURAL_PITCH = 1;

export interface SpeakOptions {
  /** 1 = natural speed (the default). */
  rate?: number;
  /** Voice to use; omitted = the device's choice for the language (chosenVoice), null = the browser's default voice. */
  voice?: SpeechSynthesisVoice | null;
  /** The engine failed after speak() returned true, and the device's own voice could not say it either. */
  onFailure?: () => void;
}

/** Engine errors where the device's own voice can still speak (a network voice offline or on a bad connection). */
const RETRY_ERRORS: ReadonlySet<string> = new Set([
  "network",
  "synthesis-failed",
  "synthesis-unavailable",
  "voice-unavailable",
  "audio-hardware",
]);

/** No connection for sure (navigator.onLine true only means a network is there, so it is not trusted the other way). */
export function isOffline(): boolean {
  try {
    return typeof navigator !== "undefined" && navigator.onLine === false;
  } catch {
    return false;
  }
}

export function getSpeechSynthesis(): SpeechSynthesis | null {
  try {
    return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined"
      ? window.speechSynthesis
      : null;
  } catch {
    return null;
  }
}

/** Choices made on this page: they hold even when the browser refuses to store them (private window, blocked data). */
const pageChoices = new Map<string, string | null>();

/** The voice chosen for the language on this device (its voiceURI), or null when none was chosen. */
export function savedVoiceId(language: string): string | null {
  const key = voiceStorageKey(language);
  return pageChoices.has(key) ? (pageChoices.get(key) ?? null) : readSavedVoiceURI(language);
}

/** Remembers the chosen voice for the language (null = back to the best one). false when only this page keeps it. */
export function rememberVoice(language: string, voiceId: string | null): boolean {
  pageChoices.set(voiceStorageKey(language), voiceId);
  return saveVoiceURI(language, voiceId);
}

/** Test helper: forgets the choices kept by the page. */
export function forgetPageVoiceChoices(): void {
  pageChoices.clear();
}

/** The installed voices for the language, best first; null while the browser has not listed its voices yet. */
export function rankedVoices(language: string, synthesis: SpeechSynthesis | null = getSpeechSynthesis()): SpeechSynthesisVoice[] | null {
  if (!synthesis) return [];
  let voices: SpeechSynthesisVoice[];
  try {
    voices = synthesis.getVoices() ?? [];
  } catch {
    return [];
  }
  return voices.length === 0 ? null : rankVoices(voices, language, { offline: isOffline() });
}

/**
 * Among the ranked voices, the one the cues use: the saved choice, else the best. Offline a saved network voice would
 * say nothing: the device's best one then (the choice is back with the connection).
 */
export function voiceInUse<V extends SpeechSynthesisVoice>(ranked: readonly V[], language: string): V | null {
  const voice = pickVoice(ranked, savedVoiceId(language));
  if (voice && !voice.localService && isOffline()) return ranked.find((entry) => entry.localService) ?? voice;
  return voice;
}

/** The voice to speak the language with; null = none for this language, undefined = the list is not known yet. */
export function chosenVoice(language: string): SpeechSynthesisVoice | null | undefined {
  const ranked = rankedVoices(language);
  return ranked === null ? undefined : voiceInUse(ranked, language);
}

/** The best voice of the device itself for the language (it needs no connection), or null. */
function bestLocalVoice(language: string): SpeechSynthesisVoice | null {
  return rankedVoices(language)?.find((voice) => voice.localService) ?? null;
}

/** The last utterance handed to the engine: a failure of an older one (replaced or cancelled since) is not retried. */
let latest: SpeechSynthesisUtterance | null = null;

/** Speaks the text in the language, replacing what is being said. false when nothing could be handed to the engine. */
export function speak(text: string, language: string, options: SpeakOptions = {}): boolean {
  const synthesis = getSpeechSynthesis();
  if (!synthesis || !text.trim()) return false;
  try {
    const voice = options.voice === undefined ? chosenVoice(language) : options.voice;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = (voice && normalizeLang(voice.lang)) || language;
    if (voice) utterance.voice = voice;
    utterance.rate = options.rate ?? NATURAL_RATE;
    utterance.pitch = NATURAL_PITCH;
    utterance.onerror = (event) => {
      // "canceled" and "interrupted": a newer cue replaced this one, nothing failed
      if (latest !== utterance || !RETRY_ERRORS.has(event.error)) return;
      latest = null;
      try {
        const local = voice && !voice.localService ? bestLocalVoice(language) : null;
        if (local && speak(text, language, { ...options, voice: local })) return;
      } catch {
        // fall through to onFailure
      }
      options.onFailure?.();
    };
    latest = utterance;
    synthesis.cancel();
    // Chrome can leave the engine paused after the page was hidden: an utterance would then wait forever
    if (synthesis.paused) synthesis.resume();
    synthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

/** Inside a user gesture: a silent first utterance (iOS), and asks the browser to load its voices (Chrome). */
export function primeSpeech(): void {
  const synthesis = getSpeechSynthesis();
  if (!synthesis) return;
  try {
    synthesis.getVoices();
    const primer = new SpeechSynthesisUtterance(" ");
    primer.volume = 0;
    synthesis.speak(primer);
  } catch {
    // ignore: the cues fall back to beeps and vibration
  }
}

export function cancelSpeech(): void {
  // A failure reported after a stop must not speak again
  latest = null;
  try {
    getSpeechSynthesis()?.cancel();
  } catch {
    // ignore
  }
}

/** Calls the listener when the browser's voice list changes (late loading, a voice installed). Returns the unsubscribe. */
export function onVoicesChanged(listener: () => void): () => void {
  const synthesis = getSpeechSynthesis();
  if (!synthesis || typeof synthesis.addEventListener !== "function") return () => undefined;
  try {
    synthesis.addEventListener("voiceschanged", listener);
  } catch {
    return () => undefined;
  }
  return () => {
    try {
      synthesis.removeEventListener("voiceschanged", listener);
    } catch {
      // ignore
    }
  };
}
