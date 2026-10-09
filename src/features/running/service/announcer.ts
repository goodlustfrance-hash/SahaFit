import {
  NATURAL_RATE,
  SPEECH_LANGUAGES,
  canSpeak,
  cancelSpeech,
  chosenVoice,
  primeSpeech,
  speak,
  speechLanguage,
} from "@/shared/lib/speech/speech";
import { ensureAudioContext, playTone, vibrate } from "@/shared/lib/audio-feedback";

/**
 * Spoken announcements during a run (laps, goal marks, interval phases, automatic pauses).
 *
 * The texts come from the UI layer (i18n, see tracker.setAnnouncementFormatter); this module only speaks them in the
 * page language (<html lang>), with a vibration and, when speech is not possible or fails, a short beep instead. The
 * voice is the one chosen on this device for the language, else the best installed one, at a natural rate
 * (src/shared/lib/speech: the phone's own engine in the store apps, the browser's elsewhere; an Android app build
 * without the speech plugin has none, and beeps). Nothing guarantees that a web page can speak with the screen locked:
 * announcements are a comfort, never a data source. unlock() must be called from a user gesture (the "Démarrer"
 * button): browsers only let a page play sound after one.
 */

export interface AnnounceOptions {
  voice: boolean;
  vibrate: boolean;
  /** The beep when the text cannot be said (true by default); false when the caller has its own sound for the cue. */
  fallbackBeep?: boolean;
}

export interface Announcer {
  /** From a user gesture: resumes the audio context and primes speech (iOS). */
  unlock(): void;
  /** A speech engine exists, and a voice for the language when the voice list is known. */
  available(locale?: string): boolean;
  announce(text: string | null, options: AnnounceOptions): void;
  cancel(): void;
}

/** App locale → speech language (shared with the bag rounds and the voice chooser). */
export const VOICE_LANGUAGES = SPEECH_LANGUAGES;

const VIBRATION_PATTERN = [120, 80, 120];
const BEEP_HZ = 880;
const BEEP_S = 0.18;

export const voiceLanguage = speechLanguage;

const pageLocale = () => (typeof document !== "undefined" ? document.documentElement.lang || null : null);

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
    if (!canSpeak()) return false;
    // undefined (voice list not loaded yet) still speaks, with the engine's default voice for the language
    return chosenVoice(voiceLanguage(locale ?? pageLocale())) !== null;
  };

  return {
    unlock() {
      try {
        ensureAudioContext(audio);
      } catch {
        // ignore: announcements fall back to vibration
      }
      // iOS only lets a page speak after a first utterance made inside a user gesture (the app's engine: its voices are
      // listed again instead)
      primeSpeech();
    },

    available,

    announce(text, options) {
      if (options.vibrate) vibrate(VIBRATION_PATTERN);
      if (!options.voice) return;
      const fallback = options.fallbackBeep === false ? undefined : beep;
      if (!text || !available()) {
        fallback?.();
        return;
      }
      // A new announcement replaces an old one still being spoken (never a queue of stale texts). The beep also comes
      // when the engine fails later (a network voice without a connection and no voice of the device to say it, the
      // app's engine without voice data for the language): nothing waits for the engine
      if (!speak(text, voiceLanguage(pageLocale()), { rate: NATURAL_RATE, onFailure: fallback })) fallback?.();
    },

    cancel() {
      cancelSpeech();
    },
  };
}
