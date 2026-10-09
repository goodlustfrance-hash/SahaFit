import { normalizeLang } from "./voice-ranking";

import type { NativePlatform } from "@/shared/lib/native/store-app";
import type { VoiceLike } from "./voice-ranking";

/**
 * Voices of the store app's own speech engine (pure: no plugin access, unit-tested with real lists in
 * native-voices.test.ts), as @capacitor-community/text-to-speech lists them with getSupportedVoices():
 *
 * - iOS (AVSpeechSynthesizer): name and identifier are the ones WebKit gives ("Thomas", "com.apple.voice.enhanced.
 *   fr-FR.Thomas"), so the ranking, the labels and a choice saved with the web engine all carry over. The list also has
 *   the downloaded Premium and Enhanced voices, which the web view does not always expose.
 * - Android (TextToSpeech, usually Google's Speech Services): the voice's own name is an engine id ("fr-fr-x-frd-local",
 *   "fr-fr-x-frd-network", "fr-FR-language"), which the plugin gives as voiceURI; its "name" is only the locale in the
 *   phone's language ("français France"), so the id is used as the name too. "-network" voices need a connection.
 *   "<lang>-language" is the engine's own voice for the locale (the one the phone uses everywhere): it is marked as the
 *   default, and comes first among the voices of the device of its region.
 * The plugin speaks with a voice given by its position in that list (index): kept with each voice.
 */

/** A native voice in the shape the ranking reads, with what the plugin needs to speak with it. */
export interface NativeVoice extends VoiceLike {
  /** Position in the plugin's list: speak({ voice: index }). Valid as long as the device's voices do not change. */
  readonly index: number;
  readonly engine: NativePlatform;
  /** The language as the engine gave it ("fr-FR", "cmn-CN"): handed back to speak() unchanged. */
  readonly engineLang: string;
}

export function isNativeVoice(voice: VoiceLike | null | undefined): voice is NativeVoice {
  return Boolean(voice) && typeof (voice as Partial<NativeVoice>).index === "number" && typeof (voice as Partial<NativeVoice>).engine === "string";
}

/** "cmn" is ISO 639-3 Mandarin, which Android engines may report for the Chinese voices: the app's texts are "zh". */
const MACRO_LANGUAGES: Readonly<Record<string, string>> = { cmn: "zh" };

/** The engine's language as the ranking reads it ("fr_FR" → "fr-FR", "cmn-CN" → "zh-CN"). */
export function nativeVoiceLang(lang: string): string {
  const normalized = normalizeLang(lang);
  const [base, ...rest] = normalized.split("-");
  const mapped = base ? MACRO_LANGUAGES[base] : undefined;
  return mapped ? [mapped, ...rest].join("-") : normalized;
}

/** Android "<lang>-language" voice: the engine's own voice for the locale (what setLanguage() uses). */
export const isAndroidDefaultVoiceId = (id: string) => /-language$/i.test(id.trim());

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/**
 * The plugin's list mapped to the ranking's shape, each voice keeping its index in that list. Entries without an id or
 * a language are dropped (their index is never reused). Anything else than a list gives no voice.
 */
export function toNativeVoices(list: unknown, engine: NativePlatform): NativeVoice[] {
  if (!Array.isArray(list)) return [];
  const voices: NativeVoice[] = [];
  list.forEach((entry: unknown, index) => {
    if (!entry || typeof entry !== "object") return;
    const raw = entry as Record<string, unknown>;
    const id = text(raw.voiceURI);
    const engineLang = text(raw.lang);
    const lang = nativeVoiceLang(engineLang);
    if (!id || !lang) return;
    const android = engine === "android";
    voices.push({
      name: android ? id : text(raw.name) || id,
      lang,
      voiceURI: id,
      // iOS voices are all on the device; on Android false means the voice needs a connection
      localService: raw.localService !== false,
      default: android ? isAndroidDefaultVoiceId(id) : raw.default === true,
      index,
      engine,
      engineLang,
    });
  });
  return voices;
}

/**
 * Which voice of its language an Android engine id is ("fr-fr-x-frd-local" and "fr-fr-x-frd-network" → "frd", the same
 * speaker; Samsung's "fr-FR-SMTf00" → "smtf00"); null for the "<lang>-language" default voice.
 */
export function androidVoiceVariant(id: string): string | null {
  const lower = id.trim().toLowerCase();
  if (!lower || isAndroidDefaultVoiceId(lower)) return null;
  const core = lower.replace(/-(local|network)$/, "").replace(/^[a-z]{2,3}[-_][a-z0-9]{2,4}[-_](?:x[-_])?/, "");
  return core || lower;
}

/**
 * A number per Android voice, 1… within its language and region, in the order of their ids: the local and the network
 * version of a speaker get the same number ("voix 4" and "voix 4 (en ligne)"), whatever the order of the list. The
 * default voice and the other engines' voices have none.
 */
export function androidVoiceNumbers(voices: readonly VoiceLike[]): Map<VoiceLike, number> {
  const variants = new Map<string, Set<string>>();
  const androidVoices = voices.filter((voice): voice is NativeVoice => isNativeVoice(voice) && voice.engine === "android");
  for (const voice of androidVoices) {
    const variant = androidVoiceVariant(voice.voiceURI);
    if (variant === null) continue;
    const key = normalizeLang(voice.lang);
    variants.set(key, (variants.get(key) ?? new Set()).add(variant));
  }
  const order = new Map([...variants].map(([lang, set]) => [lang, [...set].sort()]));
  const numbers = new Map<VoiceLike, number>();
  for (const voice of androidVoices) {
    const variant = androidVoiceVariant(voice.voiceURI);
    const position = variant === null ? -1 : (order.get(normalizeLang(voice.lang))?.indexOf(variant) ?? -1);
    if (position >= 0) numbers.set(voice, position + 1);
  }
  return numbers;
}
