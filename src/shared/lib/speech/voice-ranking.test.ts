import { describe, expect, it } from "vitest";

import {
  isNoveltyVoice,
  isRoboticVoice,
  languageTier,
  namesVoiceQuality,
  normalizeLang,
  pickVoice,
  rankVoices,
  regionOf,
  voiceGrade,
} from "./voice-ranking";
import {
  ANDROID_CHROME_VOICES,
  ANDROID_ENGINE_VOICES,
  IOS_VOICES,
  IOS_VOICES_DOWNLOADED,
  WINDOWS_CHROME_VOICES,
  WINDOWS_EDGE_VOICES,
} from "./test-utils/voice-lists";

import type { VoiceLike } from "./voice-ranking";

const names = (voices: VoiceLike[]) => voices.map((voice) => voice.name);
const uris = (voices: VoiceLike[]) => voices.map((voice) => voice.voiceURI);

describe("language tags", () => {
  it("normalizes case and the Android underscore", () => {
    expect(normalizeLang("fr_FR")).toBe("fr-FR");
    expect(normalizeLang(" FR-fr ")).toBe("fr-FR");
    expect(normalizeLang("zh-hans-cn")).toBe("zh-Hans-CN");
    expect(normalizeLang("ar-001")).toBe("ar-001");
    expect(normalizeLang("")).toBe("");
    expect(regionOf("zh-Hans-CN")).toBe("CN");
    expect(regionOf("ar")).toBeNull();
  });

  it("puts the app's region first, then the listed regions, then the others; another language is out", () => {
    expect(languageTier("fr-FR", "fr-FR")).toBe(0);
    expect(languageTier("fr-CA", "fr-FR")).toBeLessThan(languageTier("fr-BE", "fr-FR"));
    expect(languageTier("fr-BE", "fr-FR")).toBeLessThan(languageTier("fr-LU", "fr-FR"));
    expect(languageTier("pt-PT", "pt-PT")).toBeLessThan(languageTier("pt-BR", "pt-PT"));
    expect(languageTier("es-MX", "es-ES")).toBeLessThan(languageTier("es-US", "es-ES"));
    expect(languageTier("zh-TW", "zh-CN")).toBe(1);
    expect(languageTier("ar-EG", "ar-SA")).toBe(0);
    expect(languageTier("ar-001", "ar-SA")).toBe(0);
    expect(languageTier("en-US", "fr-FR")).toBe(-1);
    expect(languageTier("yue-HK", "zh-CN")).toBe(-1);
  });

  it("never reads the Mandarin texts with a Cantonese voice (Hong Kong, Macao, yue)", () => {
    expect(languageTier("zh-HK", "zh-CN")).toBe(-1);
    expect(languageTier("zh-Hant-HK", "zh-CN")).toBe(-1);
    expect(languageTier("zh-MO", "zh-CN")).toBe(-1);
    expect(languageTier("zh-yue", "zh-CN")).toBe(-1);
    // A device with only the Hong Kong voice: no voice at all, the cues beep
    expect(
      rankVoices(
        IOS_VOICES.filter((voice) => voice.lang === "zh-HK"),
        "zh-CN",
      ),
    ).toEqual([]);
    expect(names(rankVoices(WINDOWS_CHROME_VOICES, "zh-CN"))).toEqual(["Google 普通话（中国大陆）", "Google 國語（臺灣）"]);
  });
});

describe("rankVoices on an iPhone with nothing downloaded", () => {
  it("speaks French with Thomas (France) before Amélie (Canada), never an Eloquence voice", () => {
    expect(names(rankVoices(IOS_VOICES, "fr-FR"))).toEqual(["Thomas", "Amélie"]);
  });

  it("speaks English with Samantha, then the other regions, and never a novelty or Eloquence voice", () => {
    const ranked = rankVoices(IOS_VOICES, "en-US");
    expect(names(ranked)).toEqual(["Samantha", "Daniel", "Karen", "Moira", "Tessa", "Rishi"]);
    for (const voice of ranked) {
      expect(isNoveltyVoice(voice)).toBe(false);
      expect(isRoboticVoice(voice)).toBe(false);
    }
  });

  it("finds the right voice in every app language", () => {
    expect(rankVoices(IOS_VOICES, "es-ES")[0].name).toBe("Mónica");
    expect(names(rankVoices(IOS_VOICES, "es-ES"))).toEqual(["Mónica", "Paulina"]);
    expect(names(rankVoices(IOS_VOICES, "pt-PT"))).toEqual(["Joana", "Luciana"]);
    expect(names(rankVoices(IOS_VOICES, "ru-RU"))).toEqual(["Milena"]);
    expect(names(rankVoices(IOS_VOICES, "zh-CN"))).toEqual(["Tingting", "Meijia"]);
    expect(names(rankVoices(IOS_VOICES, "ar-SA"))).toEqual(["Majed"]);
  });
});

describe("rankVoices on an iPhone with downloaded voices", () => {
  it("prefers the Enhanced voice of France over the compact one, and keeps the region before the quality", () => {
    const ranked = rankVoices(IOS_VOICES_DOWNLOADED, "fr-FR");
    expect(uris(ranked)).toEqual([
      "com.apple.voice.enhanced.fr-FR.Audrey",
      "com.apple.voice.enhanced.fr-FR.Thomas",
      "com.apple.voice.compact.fr-FR.Thomas",
      "com.apple.voice.premium.fr-CA.Amelie",
      "com.apple.voice.compact.fr-CA.Amelie",
    ]);
  });

  it("puts a Premium voice first", () => {
    expect(rankVoices(IOS_VOICES_DOWNLOADED, "en-US")[0].voiceURI).toBe("com.apple.voice.premium.en-US.Ava");
  });
});

describe("rankVoices on Android Chrome", () => {
  it("takes the voice of the app's region, then the other regions", () => {
    expect(names(rankVoices(ANDROID_CHROME_VOICES, "fr-FR"))).toEqual(["français France", "français Canada"]);
    expect(names(rankVoices(ANDROID_CHROME_VOICES, "pt-PT"))).toEqual(["português Portugal", "português Brasil"]);
    expect(names(rankVoices(ANDROID_CHROME_VOICES, "es-ES"))).toEqual(["español España", "español Estados Unidos"]);
    expect(names(rankVoices(ANDROID_CHROME_VOICES, "zh-CN"))).toEqual(["中文 中国", "中文 台灣"]);
    expect(names(rankVoices(ANDROID_CHROME_VOICES, "en-US"))).toEqual(["English United States", "English United Kingdom"]);
  });

  it("accepts an Arabic voice without region", () => {
    expect(names(rankVoices(ANDROID_CHROME_VOICES, "ar-SA"))).toEqual(["العربية"]);
  });

  it("reads underscored languages and prefers the offline voice at equal quality", () => {
    expect(names(rankVoices(ANDROID_ENGINE_VOICES, "fr-FR"))).toEqual(["fr-fr-x-frc-local", "fr-fr-x-frc-network", "fr-ca-x-caa-local"]);
  });
});

describe("rankVoices on Windows", () => {
  it("Edge: the Natural voices of the region before the old Windows voices, the other regions after", () => {
    const ranked = names(rankVoices(WINDOWS_EDGE_VOICES, "fr-FR"));
    expect(ranked.slice(0, 2)).toEqual([
      "Microsoft Denise Online (Natural) - French (France)",
      "Microsoft Henri Online (Natural) - French (France)",
    ]);
    expect(ranked.slice(2, 5)).toEqual([
      "Microsoft Hortense - French (France)",
      "Microsoft Julie - French (France)",
      "Microsoft Paul - French (France)",
    ]);
    expect(ranked.slice(5)).toEqual([
      "Microsoft Sylvie Online (Natural) - French (Canada)",
      "Microsoft Charline Online (Natural) - French (Belgium)",
    ]);
  });

  it("Edge: Natural voices win over the local default voice in English, and every Arabic region counts", () => {
    expect(rankVoices(WINDOWS_EDGE_VOICES, "en-US")[0].name).toBe("Microsoft Aria Online (Natural) - English (United States)");
    expect(names(rankVoices(WINDOWS_EDGE_VOICES, "ar-SA"))).toEqual([
      "Microsoft Hamed Online (Natural) - Arabic (Saudi Arabia)",
      "Microsoft Salma Online (Natural) - Arabic (Egypt)",
    ]);
    expect(rankVoices(WINDOWS_EDGE_VOICES, "pt-PT")[0].name).toBe("Microsoft Raquel Online (Natural) - Portuguese (Portugal)");
  });

  it("Chrome: the Google voice before the local Windows voice, even the default one", () => {
    expect(names(rankVoices(WINDOWS_CHROME_VOICES, "fr-FR"))).toEqual(["Google français", "Microsoft Hortense - French (France)"]);
    expect(names(rankVoices(WINDOWS_CHROME_VOICES, "en-US"))).toEqual([
      "Google US English",
      "Microsoft David - English (United States)",
      "Google UK English Female",
    ]);
    expect(rankVoices(WINDOWS_CHROME_VOICES, "pt-PT")[0].name).toBe("Google português do Brasil");
    expect(rankVoices(WINDOWS_CHROME_VOICES, "ar-SA")).toEqual([]);
  });

  it("offline: the voices of the device before the network ones, which say nothing without a connection", () => {
    const offline = { offline: true };
    expect(names(rankVoices(WINDOWS_CHROME_VOICES, "fr-FR", offline))).toEqual(["Microsoft Hortense - French (France)", "Google français"]);
    expect(rankVoices(WINDOWS_CHROME_VOICES, "en-US", offline)[0].name).toBe("Microsoft David - English (United States)");
    expect(names(rankVoices(WINDOWS_EDGE_VOICES, "fr-FR", offline)).slice(0, 3)).toEqual([
      "Microsoft Hortense - French (France)",
      "Microsoft Julie - French (France)",
      "Microsoft Paul - French (France)",
    ]);
    // Only network voices: kept in their order (the engine's failure then falls back, see speech.ts)
    expect(rankVoices(WINDOWS_CHROME_VOICES, "pt-PT", offline)[0].name).toBe("Google português do Brasil");
    // Phones: every voice is local, the order does not change
    expect(uris(rankVoices(IOS_VOICES_DOWNLOADED, "fr-FR", offline))).toEqual(uris(rankVoices(IOS_VOICES_DOWNLOADED, "fr-FR")));
  });
});

describe("robotic and novelty voices", () => {
  it("knows the Apple novelty voices, even under their older voiceURI", () => {
    const novelty = IOS_VOICES.filter(isNoveltyVoice).map((voice) => voice.name);
    expect(novelty.sort()).toEqual(
      [
        "Albert",
        "Bad News",
        "Bahh",
        "Bells",
        "Boing",
        "Bubbles",
        "Cellos",
        "Good News",
        "Jester",
        "Organ",
        "Superstar",
        "Trinoids",
        "Whisper",
        "Wobble",
        "Zarvox",
      ].sort(),
    );
  });

  it("knows Eloquence, MacInTalk and eSpeak voices, but not a vendor voice with the same first name", () => {
    expect(
      isRoboticVoice({ name: "Sandy (French (France))", lang: "fr-FR", voiceURI: "com.apple.eloquence.fr-FR.Sandy", localService: true }),
    ).toBe(true);
    // Chrome on a Mac gives the name as voiceURI
    expect(
      isRoboticVoice({
        name: "Grand-mère (français (France))",
        lang: "fr-FR",
        voiceURI: "Grand-mère (français (France))",
        localService: true,
      }),
    ).toBe(true);
    expect(isRoboticVoice({ name: "Fred", lang: "en-US", voiceURI: "com.apple.speech.synthesis.voice.Fred", localService: true })).toBe(
      true,
    );
    expect(
      isRoboticVoice({ name: "espeak-ng French", lang: "fr", voiceURI: "urn:moz-tts:speechd:espeak-ng French?fr", localService: true }),
    ).toBe(true);
    expect(
      isRoboticVoice({ name: "Microsoft Sandy - English", lang: "en-US", voiceURI: "Microsoft Sandy - English", localService: true }),
    ).toBe(false);
    expect(isRoboticVoice({ name: "Thomas", lang: "fr-FR", voiceURI: "com.apple.voice.compact.fr-FR.Thomas", localService: true })).toBe(
      false,
    );
  });

  it("keeps robotic voices as a last resort when the language has nothing else", () => {
    const onlyEloquence = IOS_VOICES.filter((voice) => voice.voiceURI.includes("eloquence"));
    expect(names(rankVoices(onlyEloquence, "fr-FR"))[0]).toBe("Eddy (French (France))");
    expect(rankVoices(IOS_VOICES.filter(isNoveltyVoice), "en-US")).toEqual([]);
  });
});

describe("voice grades", () => {
  const voice = (name: string, voiceURI = name): VoiceLike => ({ name, lang: "fr-FR", voiceURI, localService: true });

  it("reads the quality from the name or the voiceURI", () => {
    expect(voiceGrade(voice("Amélie", "com.apple.voice.premium.fr-CA.Amelie"), "fr-FR")).toBe("premium");
    expect(voiceGrade(voice("Thomas (Améliorée)"), "fr-FR")).toBe("enhanced");
    expect(voiceGrade(voice("Thomas", "com.apple.ttsbundle.Thomas-premium"), "fr-FR")).toBe("premium");
    expect(voiceGrade(voice("Microsoft Denise Online (Natural) - French (France)"), "fr-FR")).toBe("natural");
    expect(voiceGrade(voice("fr-FR-Neural2-A"), "fr-FR")).toBe("natural");
    expect(voiceGrade(voice("Google français"), "fr-FR")).toBe("google");
    expect(voiceGrade(voice("Marie"), "fr-FR")).toBe("known");
    expect(voiceGrade(voice("Thomas", "com.apple.voice.compact.fr-FR.Thomas"), "fr-FR")).toBe("known_compact");
    expect(voiceGrade(voice("Jacques", "com.apple.voice.compact.fr-FR.Jacques"), "fr-FR")).toBe("compact");
    expect(voiceGrade(voice("français France"), "fr-FR")).toBe("standard");
  });

  it("knows a quality named in any of the languages iOS uses", () => {
    expect(namesVoiceQuality("Thomas (amélioré)")).toBe(true);
    expect(namesVoiceQuality("Audrey (mejorada)")).toBe(true);
    expect(namesVoiceQuality("Милена (улучшенный)")).toBe(true);
    expect(namesVoiceQuality("婷婷（增强）")).toBe(true);
    expect(namesVoiceQuality("Ava (Premium)")).toBe(true);
    expect(namesVoiceQuality("Thomas")).toBe(false);
  });
});

describe("pickVoice", () => {
  const ranked = rankVoices(IOS_VOICES_DOWNLOADED, "fr-FR");

  it("returns the saved voice when it is still installed", () => {
    expect(pickVoice(ranked, "com.apple.voice.compact.fr-CA.Amelie")?.name).toBe("Amélie");
  });

  it("falls back to the best voice when the saved one is gone or never chosen", () => {
    expect(pickVoice(ranked, "com.apple.voice.enhanced.fr-FR.Marie")?.voiceURI).toBe("com.apple.voice.enhanced.fr-FR.Audrey");
    expect(pickVoice(ranked, null)?.voiceURI).toBe("com.apple.voice.enhanced.fr-FR.Audrey");
    // A voice saved for another language is not used for French
    expect(pickVoice(ranked, "com.apple.voice.premium.en-US.Ava")?.voiceURI).toBe("com.apple.voice.enhanced.fr-FR.Audrey");
    expect(pickVoice([], "anything")).toBeNull();
  });

  it("keeps one entry per voiceURI", () => {
    const twice = [...WINDOWS_CHROME_VOICES, ...WINDOWS_CHROME_VOICES];
    expect(names(rankVoices(twice, "fr-FR"))).toEqual(["Google français", "Microsoft Hortense - French (France)"]);
  });
});
