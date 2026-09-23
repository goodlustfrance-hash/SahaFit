import { ensureAudioContext, playTone, vibrate } from "@/shared/lib/audio-feedback";

/**
 * Spoken announcements during a run (laps, goal marks, interval phases, automatic pauses).
 *
 * The texts come from the UI layer (i18n, see tracker.setAnnouncementFormatter); this module only speaks them in the
 * page language (<html lang>), with a vibration and, when speech is not possible, a short beep instead.
 * Nothing guarantees that a web page can speak with the screen locked: announcements are a comfort, never a
 * data source. unlock() must be called from a user gesture (the "Démarrer" button): browsers only let a page play
 * sound after one.
 */

export interface AnnounceOptions {
  voice: boolean;
  vibrate: boolean;
}

export interface Announcer {
  /** From a user gesture: resumes the audio context and primes speech (iOS). */
  unlock(): void;
  /** Speech synthesis exists, and a voice for the language when the voice list is known. */
  available(locale?: string): boolean;
  announce(text: string | null, options: AnnounceOptions): void;
  cancel(): void;
}

/** App locale → speech language. */
export const VOICE_LANGUAGES: Readonly<Record<string, string>> = {
  fr: "fr-FR",
  en: "en-US",
  es: "es-ES",
  pt: "pt-PT",
  ru: "ru-RU",
  "zh-CN": "zh-CN",
  ar: "ar-SA",
};

const VIBRATION_PATTERN = [120, 80, 120];
const BEEP_HZ = 880;
const BEEP_S = 0.18;

export function voiceLanguage(locale: string | null | undefined): string {
  if (!locale) return VOICE_LANGUAGES.fr;
  return VOICE_LANGUAGES[locale] ?? VOICE_LANGUAGES[locale.split("-")[0]] ?? locale;
}

const pageLocale = () => (typeof document !== "undefined" ? document.documentElement.lang || null : null);

const speech = (): SpeechSynthesis | null =>
  typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined"
    ? window.speechSynthesis
    : null;

function findVoice(synthesis: SpeechSynthesis, language: string): SpeechSynthesisVoice | null | undefined {
  const voices = synthesis.getVoices();
  // Unknown until the browser loaded them: undefined = "cannot tell"
  if (voices.length === 0) return undefined;
  const lower = language.toLowerCase();
  const prefix = lower.split("-")[0];
  return (
    voices.find((voice) => voice.lang.toLowerCase() === lower) ??
    voices.find((voice) => voice.lang.toLowerCase().replace("_", "-").startsWith(`${prefix}-`) || voice.lang.toLowerCase() === prefix) ??
    null
  );
}

export function createAnnouncer(): Announcer {
  const audio: { current: AudioContext | null } = { current: null };

  const beep = () => {
    try {
      const context = ensureAudioContext(audio);
      if (context) playTone(context, BEEP_HZ, BEEP_S, "sine", 0.2);
    } catch {
      // No audio output: the vibration (when enabled) remains
    }
  };

  const available = (locale?: string) => {
    const synthesis = speech();
    if (!synthesis) return false;
    return findVoice(synthesis, voiceLanguage(locale ?? pageLocale())) !== null;
  };

  return {
    unlock() {
      try {
        ensureAudioContext(audio);
      } catch {
        // ignore: announcements fall back to vibration
      }
      const synthesis = speech();
      if (!synthesis) return;
      try {
        // iOS only lets a page speak after a first utterance made inside a user gesture
        const primer = new SpeechSynthesisUtterance(" ");
        primer.volume = 0;
        synthesis.speak(primer);
      } catch {
        // ignore
      }
    },

    available,

    announce(text, options) {
      if (options.vibrate) vibrate(VIBRATION_PATTERN);
      if (!options.voice) return;
      const language = voiceLanguage(pageLocale());
      const synthesis = speech();
      if (!text || !synthesis || !available()) {
        beep();
        return;
      }
      try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = language;
        const voice = findVoice(synthesis, language);
        if (voice) utterance.voice = voice;
        // A new announcement replaces an old one still being spoken (never a queue of stale texts)
        synthesis.cancel();
        synthesis.speak(utterance);
      } catch {
        beep();
      }
    },

    cancel() {
      try {
        speech()?.cancel();
      } catch {
        // ignore
      }
    },
  };
}
