import { normalizeLang, pickVoice, rankVoices } from "./voice-ranking";
import { readSavedVoiceURI, saveVoiceURI, voiceStorageKey } from "./voice-preference";
import { isNativeVoice, toNativeVoices } from "./native-voices";
import { QUEUE_FLUSH, findNativeSpeech } from "./native-engine";

import type { NativePlatform } from "@/shared/lib/native/native-app";
import type { VoiceLike } from "./voice-ranking";
import type { NativeVoice } from "./native-voices";
import type { NativeSpeechEngine } from "./native-engine";

/**
 * Speech synthesis of the app (running and HIIT announcements, bag rounds calls, the voice chooser's sample).
 *
 * Two engines, chosen once per page:
 * - In the store apps built with the text-to-speech plugin (native-engine.ts): the phone's own engine, Android's
 *   TextToSpeech (the Android System WebView has no speechSynthesis) or iOS's AVSpeechSynthesizer (with the downloaded
 *   Premium and Enhanced voices). No priming is needed; the voice list is asked for asynchronously and kept, and asked
 *   again at each start (primeSpeech) and when the chooser shows or the app comes back to the front (refreshVoices).
 * - Everywhere else, the browser's Web Speech API, as before: the website, and the app builds made before the plugin
 *   (the site is remote, old builds load this code too). The old Android builds have no speech at all: the cues beep.
 *
 * - The voice is the one chosen on this device for the language (voice-preference.ts) when it is still installed,
 *   otherwise the best installed one (voice-ranking.ts), never the first one the engine lists.
 * - Natural delivery: rate 1 and pitch 1 unless a caller needs a faster call (the bag rounds combos).
 * - A new utterance replaces the one still being spoken (cancel then speak, or the plugin's Flush strategy): a cue is
 *   never queued behind a stale one.
 * - Chrome and Android list their voices late ("voiceschanged"); iOS lists them at once; the plugin answers
 *   asynchronously. While the list is unknown the engine speaks with its default voice for the language.
 * - primeSpeech() must run inside a user gesture: iOS only lets a page speak after a first utterance made in one.
 * - The network voices (desktop Chrome's Google voices, Edge's "Online (Natural)" ones, Android's "-network" ones) are
 *   natural but say nothing without a connection: offline the device's voices come first (and replace a saved network
 *   voice), and when a network voice fails the text is said once more with the best voice of the device (onFailure
 *   when that fails too, or when any other voice fails: the caller beeps).
 * Every engine call is guarded: a missing or broken speech engine never throws to the caller, and nothing waits for
 * the engine (the HIIT and running timers never depend on it).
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
const FULL_VOLUME = 1;

/** A voice of the engine in use: the browser's, or the app's native one (with its index in the plugin's list). */
export type SpeechVoice = SpeechSynthesisVoice | NativeVoice;

export interface SpeakOptions {
  /** 1 = natural speed (the default). */
  rate?: number;
  /** Voice to use; omitted = the device's choice for the language (chosenVoice), null = the engine's default voice. */
  voice?: SpeechVoice | null;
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

// ——— Engine choice ———

/** The app's native engine, looked up once per page (undefined: not yet; null: none, the web engine speaks). */
let native: NativeSpeechEngine | null | undefined;

function nativeEngine(): NativeSpeechEngine | null {
  // Never cached during the server render: the module instance there is not the page's
  if (native === undefined && typeof window !== "undefined") native = findNativeSpeech();
  return native ?? null;
}

export type SpeechEngineKind = NativePlatform | "web";

/** Who speaks on this page: the app's native engine ("android", "ios"), the browser ("web"), or nobody (null). */
export function speechEngine(): SpeechEngineKind | null {
  const engine = nativeEngine();
  if (engine) return engine.platform;
  return getSpeechSynthesis() ? "web" : null;
}

/** Something on this page can speak (a voice for the language is another question: chosenVoice). */
export function canSpeak(): boolean {
  return speechEngine() !== null;
}

/** The store app speaks with the phone's own engine (an app build with the text-to-speech plugin). */
export function hasNativeSpeech(): boolean {
  return nativeEngine() !== null;
}

// ——— Native voice list ———

interface NativeVoiceState {
  /** null: not known yet (never listed, or the plugin failed); []: the engine has no voice at all. */
  voices: NativeVoice[] | null;
  /** Date.now() when the request waiting for its answer was made (null: none waiting). */
  pendingSince: number | null;
  /** Date.now() of the last request made without being asked to (a cue, the chooser's polling). */
  lastAutoRequest: number;
  /** Number of the latest request: only its answer is taken (an older one may list voices removed since). */
  ticket: number;
  /**
   * The latest answer was a failure (the bridge threw, the plugin rejected or gave no list) and no list came since:
   * Android's engine missing or not started, whose getVoices() is null.
   */
  failed: boolean;
}

const nativeVoices: NativeVoiceState = { voices: null, pendingSince: null, lastAutoRequest: 0, ticket: 0, failed: false };
const nativeListeners = new Set<() => void>();
/** Between two requests nobody explicitly asked for, while the list is unknown (each cue would ask again otherwise). */
const AUTO_REQUEST_GAP_MS = 1000;
/** A request still unanswered after this is given up (a bridge that never answers must not block the next ones). */
const REQUEST_TIMEOUT_MS = 10_000;

function notifyNativeListeners() {
  for (const listener of [...nativeListeners]) {
    try {
      listener();
    } catch {
      // a listener never breaks the speech module
    }
  }
}

/** Asks the plugin for its voices; force = also when the list is known (a voice may have been installed since). */
function requestNativeVoices(engine: NativeSpeechEngine, force: boolean): void {
  const now = Date.now();
  if (nativeVoices.pendingSince !== null && now - nativeVoices.pendingSince < REQUEST_TIMEOUT_MS) return;
  if (!force) {
    if (nativeVoices.voices !== null || now - nativeVoices.lastAutoRequest < AUTO_REQUEST_GAP_MS) return;
    nativeVoices.lastAutoRequest = now;
  }
  const ticket = ++nativeVoices.ticket;
  nativeVoices.pendingSince = now;
  let request: ReturnType<NativeSpeechEngine["tts"]["getSupportedVoices"]>;
  try {
    request = engine.tts.getSupportedVoices();
  } catch {
    nativeVoices.pendingSince = null;
    nativeVoices.failed = true;
    return;
  }
  const settle = (voices: unknown) => {
    if (ticket !== nativeVoices.ticket) return;
    nativeVoices.pendingSince = null;
    // An engine still starting rejects, and a list that is not one is not taken for "no voice": the list stays as it was
    if (!Array.isArray(voices)) {
      nativeVoices.failed = true;
      return;
    }
    nativeVoices.failed = false;
    nativeVoices.voices = toNativeVoices(voices, engine.platform);
    notifyNativeListeners();
  };
  void Promise.resolve(request).then(
    (result) => settle(result?.voices),
    () => settle(null),
  );
}

/**
 * The app's engine refused to list its voices and has no known list: Android without a working engine (none installed,
 * disabled, or not started), every cue then beeps. False on the website and while the first answer is awaited.
 */
export function nativeVoicesFailed(): boolean {
  return nativeEngine() !== null && nativeVoices.voices === null && nativeVoices.failed;
}

/** Asks the engine for its voices again (the chooser shows, the app is back in front). Only the native engine needs it. */
export function refreshVoices(): void {
  const engine = nativeEngine();
  if (engine) requestNativeVoices(engine, true);
}

// ——— Saved choice ———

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

/**
 * Test helper: the native engine the page uses (null: none, like the website), or undefined to look it up again. The
 * native voice list and the cue in progress are forgotten.
 */
export function setNativeSpeechEngine(engine: NativeSpeechEngine | null | undefined): void {
  native = engine;
  nativeVoices.voices = null;
  nativeVoices.pendingSince = null;
  nativeVoices.lastAutoRequest = 0;
  nativeVoices.ticket++;
  nativeVoices.failed = false;
  latest = null;
}

// ——— Voices ———

/** The installed voices for the language, best first; null while the engine has not listed its voices yet. */
export function rankedVoices(language: string): SpeechVoice[] | null {
  const engine = nativeEngine();
  if (engine) {
    if (nativeVoices.voices === null) requestNativeVoices(engine, false);
    const voices = nativeVoices.voices;
    return voices === null ? null : rankVoices(voices, language, { offline: isOffline() });
  }
  const synthesis = getSpeechSynthesis();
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
export function voiceInUse<V extends VoiceLike>(ranked: readonly V[], language: string): V | null {
  const voice = pickVoice(ranked, savedVoiceId(language));
  if (voice && !voice.localService && isOffline()) return ranked.find((entry) => entry.localService) ?? voice;
  return voice;
}

/** The voice to speak the language with; null = none for this language, undefined = the list is not known yet. */
export function chosenVoice(language: string): SpeechVoice | null | undefined {
  const ranked = rankedVoices(language);
  return ranked === null ? undefined : voiceInUse(ranked, language);
}

/** The best voice of the device itself for the language (it needs no connection), or null. */
function bestLocalVoice(language: string): SpeechVoice | null {
  return rankedVoices(language)?.find((voice) => voice.localService) ?? null;
}

// ——— Speaking ———

/** The last cue handed to the engine: a failure of an older one (replaced or cancelled since) is not retried. */
let latest: object | null = null;

/** After a failed cue: once more with the device's own voice when a network voice failed, else the caller's fallback. */
function retryLocally(text: string, language: string, options: SpeakOptions, failed: SpeechVoice | null | undefined) {
  try {
    const local = failed && !failed.localService ? bestLocalVoice(language) : null;
    if (local && local !== failed && speak(text, language, { ...options, voice: local })) return;
  } catch {
    // fall through to onFailure
  }
  options.onFailure?.();
}

/**
 * The rate handed to the plugin, so a Web Speech rate sounds the same as with the browser engine. The iOS plugin maps
 * r >= 1 to 0.4 + 0.1 r (AVSpeechUtteranceDefaultSpeechRate 0.5), where WebKit, which the iOS app spoke with before,
 * maps it to 0.5 r: 5 r - 4 gives WebKit's value through the plugin (the combo calls' 1.1 → 1.5 → 0.55). Below 1 both
 * compute 0.5 r; Android's setSpeechRate takes the Web Speech rate as it is.
 */
function nativeRate(platform: NativeSpeechEngine["platform"], rate: number): number {
  return platform === "ios" && rate > 1 ? 5 * rate - 4 : rate;
}

function speakNative(engine: NativeSpeechEngine, text: string, language: string, options: SpeakOptions): boolean {
  const cue = {};
  let voice: NativeVoice | null = null;
  let request: Promise<void>;
  try {
    const chosen = options.voice === undefined ? chosenVoice(language) : options.voice;
    voice = isNativeVoice(chosen) ? chosen : null;
    request = engine.tts.speak({
      text,
      // The voice's own language: the engines refuse a language they have no voice for ("ar-SA" with only "ar-001")
      lang: voice?.engineLang || language,
      rate: nativeRate(engine.platform, options.rate ?? NATURAL_RATE),
      pitch: NATURAL_PITCH,
      volume: FULL_VOLUME,
      ...(voice ? { voice: voice.index } : {}),
      queueStrategy: QUEUE_FLUSH,
    });
  } catch {
    return false;
  }
  latest = cue;
  // A cue replaced by a newer one is never rejected (Android drops it, iOS resolves it): a rejection is a real failure,
  // a network voice offline, voice data missing ("This language is not supported"), an engine not ready or missing
  void Promise.resolve(request).catch(() => {
    if (latest !== cue) return;
    latest = null;
    retryLocally(text, language, options, voice);
  });
  return true;
}

function speakWeb(synthesis: SpeechSynthesis, text: string, language: string, options: SpeakOptions): boolean {
  try {
    const chosen = options.voice === undefined ? chosenVoice(language) : options.voice;
    const voice = chosen && !isNativeVoice(chosen) ? chosen : null;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = (voice && normalizeLang(voice.lang)) || language;
    if (voice) utterance.voice = voice;
    utterance.rate = options.rate ?? NATURAL_RATE;
    utterance.pitch = NATURAL_PITCH;
    utterance.onerror = (event) => {
      // "canceled" and "interrupted": a newer cue replaced this one, nothing failed
      if (latest !== utterance || !RETRY_ERRORS.has(event.error)) return;
      latest = null;
      retryLocally(text, language, options, voice);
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

/** Speaks the text in the language, replacing what is being said. false when nothing could be handed to the engine. */
export function speak(text: string, language: string, options: SpeakOptions = {}): boolean {
  if (!text.trim()) return false;
  const engine = nativeEngine();
  if (engine) return speakNative(engine, text, language, options);
  const synthesis = getSpeechSynthesis();
  return synthesis ? speakWeb(synthesis, text, language, options) : false;
}

/**
 * Inside a user gesture: a silent first utterance (iOS web view), and asks the engine for its voices (Chrome, and the
 * native engine, which needs no priming: its list is fetched again so a voice installed since is used).
 */
export function primeSpeech(): void {
  const engine = nativeEngine();
  if (engine) {
    requestNativeVoices(engine, true);
    return;
  }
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
  const engine = nativeEngine();
  if (engine) {
    try {
      void Promise.resolve(engine.tts.stop()).catch(() => undefined);
    } catch {
      // ignore
    }
    return;
  }
  try {
    getSpeechSynthesis()?.cancel();
  } catch {
    // ignore
  }
}

/** Calls the listener when the voice list changes (late loading, a voice installed). Returns the unsubscribe. */
export function onVoicesChanged(listener: () => void): () => void {
  if (nativeEngine()) {
    nativeListeners.add(listener);
    return () => {
      nativeListeners.delete(listener);
    };
  }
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
