import { IOS_VOICES } from "./voice-lists";

/**
 * Voice lists as @capacitor-community/text-to-speech returns them from getSupportedVoices() in the store apps, in the
 * plugin's order (its voice index is the position in this list). Trimmed to the app's languages.
 */

/** One entry of the plugin's list (its own SpeechSynthesisVoice shape). */
export interface PluginVoice {
  name: string;
  lang: string;
  voiceURI: string;
  localService: boolean;
  default: boolean;
}

/**
 * Google's Speech Services voices of one locale: "<lang>-language" (the engine's voice for the locale) and, per speaker,
 * a "-local" and a "-network" voice. The plugin names them with the locale in the phone's language (a French phone).
 */
function google(locale: string, idPrefix: string, speakers: string[], displayName: string, lang = locale): PluginVoice[] {
  const entry = (voiceURI: string, localService: boolean, voiceLang = lang): PluginVoice => ({
    name: displayName,
    lang: voiceLang,
    voiceURI,
    localService,
    default: false,
  });
  return [
    entry(`${locale}-language`, true, locale),
    ...speakers.flatMap((speaker) => [entry(`${idPrefix}-x-${speaker}-local`, true), entry(`${idPrefix}-x-${speaker}-network`, false)]),
  ];
}

/** The plugin sorts the Android voices by their id (Java's String.compareTo: the same order as a plain JS sort here). */
const byId = (voices: PluginVoice[]) => [...voices].sort((a, b) => (a.voiceURI < b.voiceURI ? -1 : a.voiceURI > b.voiceURI ? 1 : 0));

/** Pixel with Speech Services by Google, phone in French. The Mandarin voices come as "cmn", the Cantonese as "yue". */
export const ANDROID_NATIVE_VOICES: PluginVoice[] = byId([
  ...google("fr-FR", "fr-fr", ["fra", "frb", "frc", "frd", "vlf"], "français France"),
  ...google("fr-CA", "fr-ca", ["caa", "cab", "cac", "cad"], "français Canada"),
  ...google("en-US", "en-us", ["iob", "iog", "sfg", "tpf"], "anglais États-Unis"),
  ...google("en-GB", "en-gb", ["gba", "rjs"], "anglais Royaume-Uni"),
  ...google("es-ES", "es-es", ["eea", "eef"], "espagnol Espagne"),
  ...google("es-US", "es-us", ["esc", "esf"], "espagnol États-Unis"),
  ...google("pt-PT", "pt-pt", ["jfb", "pmj"], "portugais Portugal"),
  ...google("pt-BR", "pt-br", ["afs", "ptd"], "portugais Brésil"),
  ...google("ru-RU", "ru-ru", ["dfc", "ruc"], "russe Russie"),
  ...google("zh-CN", "cmn-cn", ["ccc", "ccd"], "chinois Chine", "cmn-CN"),
  ...google("zh-TW", "cmn-tw", ["ctc"], "chinois Taïwan", "cmn-TW"),
  ...google("yue-HK", "yue-hk", ["jar"], "cantonais Hong Kong"),
  ...google("ar", "ar-xa", ["arc", "ard"], "arabe ", "ar-XA"),
]);

/** The same phone with only the French voices of the device (no Google network voice, nothing else installed). */
export const ANDROID_NATIVE_FRENCH_LOCAL: PluginVoice[] = ANDROID_NATIVE_VOICES.filter(
  (voice) => voice.lang.startsWith("fr") && voice.localService,
);

const ENHANCED_IDS = new Map([
  ["com.apple.voice.compact.fr-FR.Thomas", ["Thomas (Enhanced)", "com.apple.voice.enhanced.fr-FR.Thomas"]],
  ["com.apple.voice.compact.fr-CA.Amelie", ["Amélie (Premium)", "com.apple.voice.premium.fr-CA.Amelie"]],
  ["com.apple.voice.compact.en-US.Samantha", ["Samantha (Enhanced)", "com.apple.voice.enhanced.en-US.Samantha"]],
]);

/**
 * AVSpeechSynthesisVoice.speechVoices() of an iPhone set to English, after downloading three voices in Settings: the
 * same voices and identifiers as Safari's list (IOS_VOICES), plus the downloaded ones, named with their quality as
 * AVSpeech names them. The plugin gives every iOS voice as local and none as default.
 */
export const IOS_NATIVE_VOICES: PluginVoice[] = IOS_VOICES.flatMap((voice) => {
  const plain: PluginVoice = { name: voice.name, lang: voice.lang, voiceURI: voice.voiceURI, localService: true, default: false };
  const better = ENHANCED_IDS.get(voice.voiceURI);
  return better ? [plain, { ...plain, name: better[0], voiceURI: better[1] }] : [plain];
});
