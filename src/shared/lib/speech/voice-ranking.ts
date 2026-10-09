/**
 * Ranking of the installed speech synthesis voices for a language (pure: no browser access, unit-tested with real lists
 * of iOS Safari, Android Chrome, desktop Chrome and Windows Edge in voice-ranking.test.ts).
 *
 * Order, from first to last:
 * 1. The region of the app's language before the other regions (fr-FR before fr-CA/fr-BE, pt-PT before pt-BR, es-ES
 *    before es-MX/es-US, zh-CN before zh-TW; every Arabic region counts the same). The Hong Kong and Macao Chinese
 *    voices speak Cantonese: never used for the Mandarin texts (no voice at all is better, the cues then beep).
 * 2. Within a region, the quality the name or the voiceURI reveals: Premium, "Microsoft … Online (Natural)", Neural or
 *    Natural, Enhanced (and its iOS translations), Siri, then the Google voices, then the good default voices known by
 *    name (Amélie, Thomas, Samantha, Mónica, Joana, Milena, Tingting, Maged…), then the other voices, then the iOS
 *    "compact" voices.
 * 3. At equal quality, a voice of the device (localService: it works offline) before a network one, then the browser's
 *    default, then the browser's order.
 * Offline (navigator.onLine false), every voice of the device comes before the network ones (Google, Edge "Online"),
 * which say nothing without a connection.
 * The Apple novelty voices (Albert, Bad News, Bubbles, Zarvox…) are never used. The robotic ones (Eloquence: Eddy,
 * Flo, Grandma, Grandpa, Reed, Rocko, Sandy, Shelley; the old MacInTalk Fred, Junior, Ralph, Kathy…; eSpeak) only come
 * when the language has nothing else, so a language with only them still speaks.
 */

/** The fields of a SpeechSynthesisVoice the ranking reads (a real voice or a test fixture). */
export interface VoiceLike {
  readonly name: string;
  readonly lang: string;
  readonly voiceURI: string;
  readonly localService: boolean;
  readonly default?: boolean;
}

/** Regions of each language, best first; a region not listed comes after them. */
const REGION_ORDER: Readonly<Record<string, readonly string[]>> = {
  fr: ["FR", "CA", "BE", "CH"],
  en: ["US", "GB", "AU", "CA", "IE", "NZ", "ZA", "IN"],
  es: ["ES", "MX", "US"],
  pt: ["PT", "BR"],
  ru: ["RU"],
  zh: ["CN", "TW"],
};

/** Regions whose voices speak another language than the app's texts: Cantonese in Hong Kong and Macao. */
const OTHER_SPOKEN_LANGUAGE: Readonly<Record<string, readonly string[]>> = {
  zh: ["HK", "MO"],
};

/** Languages whose regions all count the same (Saudi, Egyptian, generic "ar-001"… voices all read Modern Standard Arabic). */
export const ANY_REGION: ReadonlySet<string> = new Set(["ar"]);

/** Good voices known by name, per language (lowercase, without accents or hyphens). */
const KNOWN_GOOD: Readonly<Record<string, ReadonlySet<string>>> = {
  fr: new Set(["amelie", "thomas", "audrey", "marie", "aurelie", "virginie", "chantal", "nicolas"]),
  en: new Set([
    "samantha",
    "ava",
    "evan",
    "zoe",
    "allison",
    "alex",
    "tom",
    "susan",
    "nathan",
    "nicky",
    "joelle",
    "noelle",
    "daniel",
    "serena",
    "kate",
    "oliver",
    "karen",
    "lee",
    "moira",
    "tessa",
    "rishi",
  ]),
  es: new Set([
    "monica",
    "paulina",
    "jorge",
    "juan",
    "marisol",
    "diego",
    "isabela",
    "angelica",
    "francisca",
    "jimena",
    "soledad",
    "carlos",
  ]),
  pt: new Set(["joana", "catarina", "luciana", "felipe", "fernanda"]),
  ru: new Set(["milena", "yuri", "katya"]),
  zh: new Set(["tingting", "lili", "lilian", "yushu", "limu", "meijia", "sinji", "yaoyao"]),
  ar: new Set(["maged", "majed", "tarik"]),
};

/**
 * Apple sound-effect voices (English only): never used, never listed. Some keep an older id in their voiceURI: Jester is
 * "…voice.Hysterical", Superstar "…voice.Princess", Wobble "…voice.Deranged".
 */
const NOVELTY = new Set([
  "albert",
  "badnews",
  "bahh",
  "bells",
  "boing",
  "bubbles",
  "cellos",
  "deranged",
  "goodnews",
  "hysterical",
  "jester",
  "organ",
  "pipeorgan",
  "princess",
  "superstar",
  "trinoids",
  "whisper",
  "wobble",
  "zarvox",
]);

/** Apple Eloquence voices (every language, also under French names on a French Mac) and the old MacInTalk voices. */
const ROBOTIC = new Set([
  "eddy",
  "flo",
  "grandma",
  "grandpa",
  "grandmere",
  "grandpere",
  "reed",
  "rocko",
  "sandy",
  "shelley",
  "fred",
  "junior",
  "ralph",
  "kathy",
  "agnes",
  "bruce",
  "vicki",
  "victoria",
]);

/** Words of a better voice in a name or a voiceURI: English, then the iOS translations of "Enhanced". */
const ENHANCED_WORDS = ["enhanced", "amelioree", "ameliore", "mejorada", "melhorada", "улучшен", "增强", "محسن"];

/** Folded text with an "Enhanced" word in one of the languages iOS names its voices in, or "Siri". */
const hasEnhancedWord = (folded: string) => ENHANCED_WORDS.some((word) => folded.includes(word)) || folded.includes("siri");

/** Lowercase, without accents, Arabic vowel marks or tatweel ("Améliorée" → "amelioree", "محسّن" → "محسن"). */
export function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ًͯ-ٟـ]/g, "")
    .toLowerCase();
}

/**
 * The text (a voice name) already says the voice's quality, whatever the language: iOS names it in the phone's system
 * language ("Thomas (amélioré)", "Audrey (mejorada)", "Милена (улучшенный)"), Premium and Siri in English.
 */
export function namesVoiceQuality(text: string): boolean {
  const folded = foldText(text);
  return folded.includes("premium") || hasEnhancedWord(folded);
}

/** "fr_FR", "FR-fr", " fr-fr " → "fr-FR"; a script keeps its title case ("zh-hans-cn" → "zh-Hans-CN"). */
export function normalizeLang(lang: string): string {
  const parts = lang.trim().replace(/_/g, "-").split("-").filter(Boolean);
  if (parts.length === 0) return "";
  const [language, ...rest] = parts;
  return [
    language.toLowerCase(),
    ...rest.map((part) => {
      if (/^[a-z]{2}$/i.test(part)) return part.toUpperCase();
      if (/^[a-z]{4}$/i.test(part)) return part[0].toUpperCase() + part.slice(1).toLowerCase();
      return part;
    }),
  ].join("-");
}

export const baseLanguage = (lang: string) => normalizeLang(lang).split("-")[0] ?? "";

/** The region of a language tag ("fr-CA" → "CA", "zh-Hans-CN" → "CN", "ar-001" → "001"), or null. */
export function regionOf(lang: string): string | null {
  const parts = normalizeLang(lang).split("-").slice(1);
  return parts.find((part) => /^([A-Z]{2}|\d{3})$/.test(part)) ?? null;
}

/**
 * How close the voice's language is to the wanted one: 0 = the wanted region, 1… = the next regions in REGION_ORDER,
 * then any other region of the language; -1 = another language (also a Cantonese "zh-HK" or "zh-yue" voice for Chinese).
 */
export function languageTier(voiceLang: string, language: string): number {
  const base = baseLanguage(language);
  if (!base || baseLanguage(voiceLang) !== base) return -1;
  if (ANY_REGION.has(base)) return 0;
  const wanted = regionOf(language);
  const region = regionOf(voiceLang);
  if (region !== null && region !== wanted && OTHER_SPOKEN_LANGUAGE[base]?.includes(region)) return -1;
  if (normalizeLang(voiceLang).split("-").includes("yue")) return -1;
  if (region !== null && region === wanted) return 0;
  const order = (REGION_ORDER[base] ?? []).filter((entry) => entry !== wanted);
  const index = region === null ? -1 : order.indexOf(region);
  return index >= 0 ? 1 + index : 1 + order.length;
}

/** The given name of a voice: "Amélie (Enhanced)" → "amelie", "Microsoft Denise Online (Natural) - French" → "denise". */
export function voiceKeyName(voice: Pick<VoiceLike, "name">): string {
  const name = voice.name.trim().replace(/^(microsoft|google|apple)\s+/i, "");
  const first = name.split(/\s+\(|\s+-\s+|\s+online\b/i)[0] ?? name;
  return foldText(first).replace(/[\s'’-]/g, "");
}

/** Last segment of an Apple voiceURI ("com.apple.speech.synthesis.voice.BadNews" → "badnews"). */
const appleVoiceId = (voiceURI: string) => {
  if (!/^com\.apple\./i.test(voiceURI)) return null;
  const last = voiceURI.split(".").pop() ?? "";
  return foldText(last.replace(/-(compact|premium|enhanced)$/i, "")).replace(/[\s_-]/g, "");
};

const isVendorVoice = (voice: VoiceLike) => /\b(microsoft|google)\b/i.test(voice.name);

/** Apple sound-effect voice (Bubbles, Zarvox…). */
export function isNoveltyVoice(voice: VoiceLike): boolean {
  if (isVendorVoice(voice)) return false;
  const id = appleVoiceId(voice.voiceURI);
  return NOVELTY.has(voiceKeyName(voice)) || (id !== null && NOVELTY.has(id));
}

/** Robotic voice: Apple Eloquence, the old MacInTalk voices, eSpeak. */
export function isRoboticVoice(voice: VoiceLike): boolean {
  const text = foldText(`${voice.name} ${voice.voiceURI}`);
  if (text.includes("eloquence") || text.includes("espeak")) return true;
  if (isVendorVoice(voice)) return false;
  const id = appleVoiceId(voice.voiceURI);
  return ROBOTIC.has(voiceKeyName(voice)) || (id !== null && ROBOTIC.has(id));
}

export type VoiceGrade = "premium" | "natural" | "enhanced" | "google" | "known" | "known_compact" | "standard" | "compact";

/**
 * The quality the name or the voiceURI reveals (robotic and novelty voices are told apart before). A known good name
 * still counts when the voice is the iOS "compact" one (Thomas, Samantha… are the voices of a new iPhone), below its
 * uncompressed version.
 */
export function voiceGrade(voice: VoiceLike, language: string): VoiceGrade {
  const text = foldText(`${voice.name} ${voice.voiceURI}`);
  if (text.includes("premium")) return "premium";
  // "Online (Natural)" (Edge), "Neural2" (Google Cloud style names)
  if (/\b(natural|neural)/.test(text)) return "natural";
  if (hasEnhancedWord(text)) return "enhanced";
  if (text.includes("google")) return "google";
  const compact = text.includes("compact");
  if (KNOWN_GOOD[baseLanguage(language)]?.has(voiceKeyName(voice))) return compact ? "known_compact" : "known";
  return compact ? "compact" : "standard";
}

const GRADE_SCORE: Record<VoiceGrade, number> = {
  premium: 100,
  natural: 95,
  enhanced: 85,
  google: 70,
  known: 50,
  known_compact: 35,
  standard: 30,
  compact: 10,
};

/** A number for the voice's quality: higher is better. */
export const voiceScore = (voice: VoiceLike, language: string): number => GRADE_SCORE[voiceGrade(voice, language)];

/** What identifies a voice in the saved choice and the chooser: its voiceURI (its name when a browser leaves it empty). */
export const voiceId = (voice: Pick<VoiceLike, "name" | "voiceURI">) => voice.voiceURI || voice.name;

export interface RankOptions {
  /** No connection (navigator.onLine false): the voices of the device first, the network ones would say nothing. */
  offline?: boolean;
}

/**
 * The voices for the language, best first (see the module comment). Same voiceURI twice (some browsers list a voice
 * once per engine) → kept once. Empty when the device has no voice for the language.
 */
export function rankVoices<V extends VoiceLike>(voices: readonly V[], language: string, { offline = false }: RankOptions = {}): V[] {
  const seen = new Set<string>();
  const candidates = voices
    .map((voice, index) => ({ voice, index, tier: languageTier(voice.lang, language) }))
    .filter(({ voice, tier }) => {
      if (tier < 0 || isNoveltyVoice(voice)) return false;
      const id = voiceId(voice);
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .map((entry) => ({ ...entry, robotic: isRoboticVoice(entry.voice), score: voiceScore(entry.voice, language) }));
  const natural = candidates.filter((entry) => !entry.robotic);
  const kept = natural.length > 0 ? natural : candidates;
  return kept
    .sort(
      (a, b) =>
        (offline ? Number(b.voice.localService) - Number(a.voice.localService) : 0) ||
        a.tier - b.tier ||
        b.score - a.score ||
        Number(b.voice.localService) - Number(a.voice.localService) ||
        Number(Boolean(b.voice.default)) - Number(Boolean(a.voice.default)) ||
        a.index - b.index,
    )
    .map(({ voice }) => voice);
}

/** The saved voice when it is still among the ranked ones, otherwise the best ranked; null when there is none. */
export function pickVoice<V extends VoiceLike>(ranked: readonly V[], savedId: string | null | undefined): V | null {
  if (savedId) {
    const saved = ranked.find((voice) => voiceId(voice) === savedId);
    if (saved) return saved;
  }
  return ranked[0] ?? null;
}
