import { baseLanguage, foldText, namesVoiceQuality, normalizeLang, regionOf } from "./voice-ranking";
import { androidVoiceNumbers, isNativeVoice } from "./native-voices";

import type { VoiceLike } from "./voice-ranking";

/**
 * Names shown in the voice chooser (pure). Never a technical id: "Microsoft Denise Online (Natural) - French (France)"
 * reads "Denise (Natural)", an Android "fr-fr-x-frd-local" or Android Chrome's "français France" reads "Français (France)"
 * (in the page language), and the iOS voices say which one is
 * the downloaded "Premium" or "Enhanced" version and which region they speak ("Amélie (Améliorée) – Canada" on a French
 * page). Two voices that would read the same are numbered.
 * The voices of the Android app's engine (native-voices.ts) read "Français (France) – voix 2", "Français (France) –
 * voix 2 (en ligne)" for the network version of the same speaker, and "Français (France) – voix par défaut" for the
 * engine's own voice of the locale, when the page gives those words (`android`).
 */

/** Words for the Android app's voices, in the page language. */
export interface AndroidVoiceTexts {
  /** "{language} – voix {number}". */
  numbered(language: string, number: number): string;
  /** "{language} – voix par défaut": the engine's own voice for the locale ("fr-FR-language"). */
  standard(language: string): string;
  /** "{name} (en ligne)": a voice that needs a connection. */
  online(name: string): string;
}

export interface VoiceLabelOptions {
  /** Speech language of the page ("fr-FR"): its region is not repeated after the names. */
  language: string;
  /** Locale of the page, for the language and region names. */
  locale: string;
  /** Words for the iOS qualities, in the page language ("Premium", "Améliorée"). */
  premium: string;
  enhanced: string;
  /** Without them the Android app's voices get their language's name, numbered like any two equal labels. */
  android?: AndroidVoiceTexts;
}

const MICROSOFT = /^Microsoft\s+(.+?)(?:\s+Online)?(?:\s+\((Natural|Neural)\))?\s+-\s+.+$/i;

/** An engine id rather than a name: "fr-fr-x-frd-local", "fr-FR-language", "com.example.voice", "fr_FR". */
function isTechnicalName(name: string, lang: string): boolean {
  if (/\s/.test(name)) return false;
  return /[._]/.test(name) || /-x-/i.test(name) || name.split("-").length >= 3 || normalizeLang(name) === normalizeLang(lang);
}

function displayName(code: string, locale: string, type: "language" | "region"): string | null {
  try {
    // "standard": "français (Canada)" rather than "français canadien", like "français (France)"
    const name = new Intl.DisplayNames([locale], { type, languageDisplay: "standard" }).of(code);
    return name && name !== code ? name : null;
  } catch {
    return null;
  }
}

/** Android Chrome's names: the language, then the region, both in the voice's own language ("français France", "中文 台灣"). */
function isLanguageRegionName(name: string, lang: string): boolean {
  const base = baseLanguage(lang);
  const ownName = base ? displayName(base, base, "language") : null;
  if (!ownName) return false;
  const folded = foldText(name);
  const language = foldText(ownName);
  return folded === language || folded.startsWith(`${language} `);
}

const capitalize = (text: string, locale: string) => {
  try {
    return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  } catch {
    return text;
  }
};

export function voiceLabel(voice: VoiceLike, { language, locale, premium, enhanced }: VoiceLabelOptions): string {
  const raw = voice.name.trim();
  if (!raw || isTechnicalName(raw, voice.lang) || isLanguageRegionName(raw, voice.lang)) {
    const lang = normalizeLang(voice.lang);
    return capitalize(displayName(lang, locale, "language") ?? (lang || raw), locale);
  }

  const microsoft = MICROSOFT.exec(raw);
  let given: string;
  let base: string;
  if (microsoft) {
    given = microsoft[1];
    base = microsoft[2] ? `${given} (${microsoft[2]})` : given;
  } else {
    given = raw.split(" (")[0];
    // iOS and macOS: the quality is in the voiceURI ("com.apple.voice.enhanced.fr-FR.Thomas"), sometimes also in the
    // name, in the phone's language ("Audrey (mejorada)" on a Spanish iPhone) or the page's: then it is not added again
    const nameText = foldText(raw);
    const uriText = foldText(voice.voiceURI);
    const named = namesVoiceQuality(raw) || [foldText(premium), foldText(enhanced)].some((word) => nameText.includes(word));
    const quality = named ? null : uriText.includes("premium") ? premium : uriText.includes("enhanced") ? enhanced : null;
    base = quality ? `${raw} (${quality})` : raw;
  }

  const region = regionOf(voice.lang);
  // A one-word name (Apple, Microsoft) says nothing of its region; "Google español de Estados Unidos" already does
  const regionName =
    region && region !== regionOf(language) && /^[A-Z]{2}$/.test(region) && !/\s/.test(given)
      ? displayName(region, locale, "region")
      : null;
  return regionName ? `${base} – ${regionName}` : base;
}

/** Regions an engine may give that are not places: CLDR's pseudo-locales ("ar-XA") and "world" ("ar-001"). */
const NOT_A_PLACE = new Set(["XA", "XB", "XC", "ZZ", "001"]);

/** "Français (France)", or the language alone when the region is not a real one. */
function languageName(lang: string, locale: string): string {
  const tag = normalizeLang(lang);
  const region = regionOf(tag);
  const shown = region && NOT_A_PLACE.has(region) ? baseLanguage(tag) : tag;
  return capitalize(displayName(shown, locale, "language") ?? displayName(baseLanguage(tag), locale, "language") ?? tag, locale);
}

/** The label of a voice of the Android app's engine; number: its rank among the voices of its locale (androidVoiceNumbers). */
export function androidVoiceLabel(voice: VoiceLike, number: number | undefined, texts: AndroidVoiceTexts, locale: string): string {
  const language = languageName(voice.lang, locale);
  const base = number === undefined ? texts.standard(language) : texts.numbered(language, number);
  return voice.localService ? base : texts.online(base);
}

/** The labels of a ranked list, in order; equal labels get a number ("Thomas 1", "Thomas 2"). */
export function voiceLabels(voices: readonly VoiceLike[], options: VoiceLabelOptions): string[] {
  const { android } = options;
  const numbers = android ? androidVoiceNumbers(voices) : null;
  const labels = voices.map((voice) =>
    android && numbers && isNativeVoice(voice) && voice.engine === "android"
      ? androidVoiceLabel(voice, numbers.get(voice), android, options.locale)
      : voiceLabel(voice, options),
  );
  const totals = new Map<string, number>();
  for (const label of labels) totals.set(label, (totals.get(label) ?? 0) + 1);
  const seen = new Map<string, number>();
  return labels.map((label) => {
    if ((totals.get(label) ?? 0) < 2) return label;
    const index = (seen.get(label) ?? 0) + 1;
    seen.set(label, index);
    return `${label} ${index}`;
  });
}
