import type { VoiceLike } from "../voice-ranking";

/**
 * Voice lists as browsers return them from speechSynthesis.getVoices() (trimmed to the app's languages, in the
 * browser's order). Names, voiceURIs and languages are copied from real devices.
 */

const apple = (name: string, lang: string, voiceURI: string, isDefault = false): VoiceLike => ({
  name,
  lang,
  voiceURI,
  localService: true,
  default: isDefault,
});

/** iPhone (iOS 17/18 Safari or WKWebView) with nothing downloaded: compact voices, Eloquence and the novelty voices. */
export const IOS_VOICES: VoiceLike[] = [
  apple("Majed", "ar-001", "com.apple.voice.compact.ar-001.Maged"),
  apple("Eddy (French (Canada))", "fr-CA", "com.apple.eloquence.fr-CA.Eddy"),
  apple("Eddy (French (France))", "fr-FR", "com.apple.eloquence.fr-FR.Eddy"),
  apple("Flo (French (France))", "fr-FR", "com.apple.eloquence.fr-FR.Flo"),
  apple("Grandma (French (France))", "fr-FR", "com.apple.eloquence.fr-FR.Grandma"),
  apple("Grandpa (French (France))", "fr-FR", "com.apple.eloquence.fr-FR.Grandpa"),
  apple("Reed (French (France))", "fr-FR", "com.apple.eloquence.fr-FR.Reed"),
  apple("Rocko (French (France))", "fr-FR", "com.apple.eloquence.fr-FR.Rocko"),
  apple("Sandy (French (France))", "fr-FR", "com.apple.eloquence.fr-FR.Sandy"),
  apple("Shelley (French (France))", "fr-FR", "com.apple.eloquence.fr-FR.Shelley"),
  apple("Amélie", "fr-CA", "com.apple.voice.compact.fr-CA.Amelie"),
  apple("Thomas", "fr-FR", "com.apple.voice.compact.fr-FR.Thomas"),
  apple("Albert", "en-US", "com.apple.speech.synthesis.voice.Albert"),
  apple("Bad News", "en-US", "com.apple.speech.synthesis.voice.BadNews"),
  apple("Bahh", "en-US", "com.apple.speech.synthesis.voice.Bahh"),
  apple("Bells", "en-US", "com.apple.speech.synthesis.voice.Bells"),
  apple("Boing", "en-US", "com.apple.speech.synthesis.voice.Boing"),
  apple("Bubbles", "en-US", "com.apple.speech.synthesis.voice.Bubbles"),
  apple("Cellos", "en-US", "com.apple.speech.synthesis.voice.Cellos"),
  apple("Daniel", "en-GB", "com.apple.voice.compact.en-GB.Daniel"),
  apple("Eddy (English (US))", "en-US", "com.apple.eloquence.en-US.Eddy"),
  apple("Flo (English (US))", "en-US", "com.apple.eloquence.en-US.Flo"),
  apple("Fred", "en-US", "com.apple.speech.synthesis.voice.Fred"),
  apple("Good News", "en-US", "com.apple.speech.synthesis.voice.GoodNews"),
  apple("Grandma (English (US))", "en-US", "com.apple.eloquence.en-US.Grandma"),
  apple("Grandpa (English (US))", "en-US", "com.apple.eloquence.en-US.Grandpa"),
  apple("Jester", "en-US", "com.apple.speech.synthesis.voice.Hysterical"),
  apple("Junior", "en-US", "com.apple.speech.synthesis.voice.Junior"),
  apple("Karen", "en-AU", "com.apple.voice.compact.en-AU.Karen"),
  apple("Kathy", "en-US", "com.apple.speech.synthesis.voice.Kathy"),
  apple("Moira", "en-IE", "com.apple.voice.compact.en-IE.Moira"),
  apple("Organ", "en-US", "com.apple.speech.synthesis.voice.Organ"),
  apple("Ralph", "en-US", "com.apple.speech.synthesis.voice.Ralph"),
  apple("Reed (English (US))", "en-US", "com.apple.eloquence.en-US.Reed"),
  apple("Rishi", "en-IN", "com.apple.voice.compact.en-IN.Rishi"),
  apple("Rocko (English (US))", "en-US", "com.apple.eloquence.en-US.Rocko"),
  apple("Samantha", "en-US", "com.apple.voice.compact.en-US.Samantha", true),
  apple("Sandy (English (US))", "en-US", "com.apple.eloquence.en-US.Sandy"),
  apple("Shelley (English (US))", "en-US", "com.apple.eloquence.en-US.Shelley"),
  apple("Superstar", "en-US", "com.apple.speech.synthesis.voice.Princess"),
  apple("Tessa", "en-ZA", "com.apple.voice.compact.en-ZA.Tessa"),
  apple("Trinoids", "en-US", "com.apple.speech.synthesis.voice.Trinoids"),
  apple("Whisper", "en-US", "com.apple.speech.synthesis.voice.Whisper"),
  apple("Wobble", "en-US", "com.apple.speech.synthesis.voice.Deranged"),
  apple("Zarvox", "en-US", "com.apple.speech.synthesis.voice.Zarvox"),
  apple("Mónica", "es-ES", "com.apple.voice.compact.es-ES.Monica"),
  apple("Paulina", "es-MX", "com.apple.voice.compact.es-MX.Paulina"),
  apple("Eddy (Spanish (Spain))", "es-ES", "com.apple.eloquence.es-ES.Eddy"),
  apple("Luciana", "pt-BR", "com.apple.voice.compact.pt-BR.Luciana"),
  apple("Joana", "pt-PT", "com.apple.voice.compact.pt-PT.Joana"),
  apple("Milena", "ru-RU", "com.apple.voice.compact.ru-RU.Milena"),
  apple("Sinji", "zh-HK", "com.apple.voice.compact.zh-HK.Sinji"),
  apple("Meijia", "zh-TW", "com.apple.voice.compact.zh-TW.Meijia"),
  apple("Tingting", "zh-CN", "com.apple.voice.compact.zh-CN.Tingting"),
  apple("Eddy (Chinese (China mainland))", "zh-CN", "com.apple.eloquence.zh-CN.Eddy"),
];

/** The same iPhone after downloading voices in Settings > Accessibility > Spoken Content > Voices. */
export const IOS_VOICES_DOWNLOADED: VoiceLike[] = [
  ...IOS_VOICES,
  apple("Audrey", "fr-FR", "com.apple.voice.enhanced.fr-FR.Audrey"),
  apple("Amélie", "fr-CA", "com.apple.voice.premium.fr-CA.Amelie"),
  apple("Ava", "en-US", "com.apple.voice.premium.en-US.Ava"),
  apple("Thomas", "fr-FR", "com.apple.voice.enhanced.fr-FR.Thomas"),
];

const android = (name: string, lang: string, isDefault = false, localService = true): VoiceLike => ({
  name,
  lang,
  voiceURI: name,
  localService,
  default: isDefault,
});

/** Android Chrome (Google speech services): one voice per language, named in that language. */
export const ANDROID_CHROME_VOICES: VoiceLike[] = [
  android("Deutsch Deutschland", "de-DE"),
  android("English United Kingdom", "en-GB"),
  android("English United States", "en-US", true),
  android("español España", "es-ES"),
  android("español Estados Unidos", "es-US"),
  android("français Canada", "fr-CA"),
  android("français France", "fr-FR"),
  android("português Brasil", "pt-BR"),
  android("português Portugal", "pt-PT"),
  android("русский Россия", "ru-RU"),
  android("العربية", "ar"),
  android("中文 中国", "zh-CN"),
  android("中文 台灣", "zh-TW"),
  android("中文 香港", "zh-HK"),
];

/** An older Android WebView/Chrome that lists the engine voices themselves, with underscores in the language. */
export const ANDROID_ENGINE_VOICES: VoiceLike[] = [
  android("fr-fr-x-frc-network", "fr_FR", false, false),
  android("fr-fr-x-frc-local", "fr_FR"),
  android("fr-ca-x-caa-local", "fr_CA"),
  android("en-us-x-sfg-local", "en_US", true),
];

const edge = (name: string, lang: string, localService = false, isDefault = false): VoiceLike => ({
  name,
  lang,
  voiceURI: name,
  localService,
  default: isDefault,
});

/** Windows Edge: the Windows voices (local) and the "Online (Natural)" voices (network). */
export const WINDOWS_EDGE_VOICES: VoiceLike[] = [
  edge("Microsoft David - English (United States)", "en-US", true, true),
  edge("Microsoft Mark - English (United States)", "en-US", true),
  edge("Microsoft Zira - English (United States)", "en-US", true),
  edge("Microsoft Hortense - French (France)", "fr-FR", true),
  edge("Microsoft Julie - French (France)", "fr-FR", true),
  edge("Microsoft Paul - French (France)", "fr-FR", true),
  edge("Microsoft Hamed Online (Natural) - Arabic (Saudi Arabia)", "ar-SA"),
  edge("Microsoft Salma Online (Natural) - Arabic (Egypt)", "ar-EG"),
  edge("Microsoft Aria Online (Natural) - English (United States)", "en-US"),
  edge("Microsoft Guy Online (Natural) - English (United States)", "en-US"),
  edge("Microsoft Sonia Online (Natural) - English (United Kingdom)", "en-GB"),
  edge("Microsoft Elvira Online (Natural) - Spanish (Spain)", "es-ES"),
  edge("Microsoft Dalia Online (Natural) - Spanish (Mexico)", "es-MX"),
  edge("Microsoft Charline Online (Natural) - French (Belgium)", "fr-BE"),
  edge("Microsoft Sylvie Online (Natural) - French (Canada)", "fr-CA"),
  edge("Microsoft Denise Online (Natural) - French (France)", "fr-FR"),
  edge("Microsoft Henri Online (Natural) - French (France)", "fr-FR"),
  edge("Microsoft Francisca Online (Natural) - Portuguese (Brazil)", "pt-BR"),
  edge("Microsoft Raquel Online (Natural) - Portuguese (Portugal)", "pt-PT"),
  edge("Microsoft Svetlana Online (Natural) - Russian (Russia)", "ru-RU"),
  edge("Microsoft Xiaoxiao Online (Natural) - Chinese (Mainland)", "zh-CN"),
  edge("Microsoft HsiaoChen Online (Natural) - Chinese (Taiwan)", "zh-TW"),
];

/** Chrome on Windows: the Windows voices (local, one is the default) then the Google voices (network). */
export const WINDOWS_CHROME_VOICES: VoiceLike[] = [
  edge("Microsoft David - English (United States)", "en-US", true, true),
  edge("Microsoft Hortense - French (France)", "fr-FR", true),
  edge("Google US English", "en-US"),
  edge("Google UK English Female", "en-GB"),
  edge("Google español", "es-ES"),
  edge("Google español de Estados Unidos", "es-US"),
  edge("Google français", "fr-FR"),
  edge("Google português do Brasil", "pt-BR"),
  edge("Google русский", "ru-RU"),
  edge("Google 普通话（中国大陆）", "zh-CN"),
  edge("Google 粤語（香港）", "zh-HK"),
  edge("Google 國語（臺灣）", "zh-TW"),
];
