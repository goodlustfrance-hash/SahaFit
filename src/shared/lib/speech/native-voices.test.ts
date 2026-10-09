import { describe, expect, it } from "vitest";

import { rankVoices } from "./voice-ranking";
import { voiceLabels } from "./voice-label";
import { ANDROID_NATIVE_VOICES, IOS_NATIVE_VOICES } from "./test-utils/native-voice-lists";
import { androidVoiceNumbers, androidVoiceVariant, isNativeVoice, nativeVoiceLang, toNativeVoices } from "./native-voices";

import type { NativeVoice } from "./native-voices";

const ids = (voices: NativeVoice[]) => voices.map((voice) => voice.voiceURI);

const ANDROID = toNativeVoices(ANDROID_NATIVE_VOICES, "android");
const IOS = toNativeVoices(IOS_NATIVE_VOICES, "ios");

const FR_LABELS = {
  language: "fr-FR",
  locale: "fr",
  premium: "Premium",
  enhanced: "Améliorée",
  android: {
    numbered: (language: string, number: number) => `${language} – voix ${number}`,
    standard: (language: string) => `${language} – voix par défaut`,
    online: (name: string) => `${name} (en ligne)`,
  },
};

describe("native voice mapping", () => {
  it("maps the Android list to the ranking's shape, keeping each voice's index in the plugin's list", () => {
    const frd = ANDROID.find((voice) => voice.voiceURI === "fr-fr-x-frd-network");
    expect(frd).toEqual({
      // The plugin's name is only the locale in the phone's language ("français France"): the id is the voice's name
      name: "fr-fr-x-frd-network",
      lang: "fr-FR",
      voiceURI: "fr-fr-x-frd-network",
      localService: false,
      default: false,
      index: ANDROID_NATIVE_VOICES.findIndex((voice) => voice.voiceURI === "fr-fr-x-frd-network"),
      engine: "android",
      engineLang: "fr-FR",
    });
    expect(ANDROID.every((voice, position) => ANDROID_NATIVE_VOICES[voice.index].voiceURI === ANDROID[position].voiceURI)).toBe(true);
    // The engine's own voice of the locale is the default one
    expect(ANDROID.filter((voice) => voice.default).map((voice) => voice.voiceURI)).toContain("fr-FR-language");
    expect(ANDROID.find((voice) => voice.voiceURI === "fr-fr-x-fra-local")?.default).toBe(false);
  });

  it("reads Mandarin reported as cmn as Chinese, and hands the engine its own language back", () => {
    expect(nativeVoiceLang("cmn-CN")).toBe("zh-CN");
    expect(nativeVoiceLang("cmn_tw")).toBe("zh-TW");
    expect(nativeVoiceLang("yue-HK")).toBe("yue-HK");
    const ccc = ANDROID.find((voice) => voice.voiceURI === "cmn-cn-x-ccc-local");
    expect(ccc?.lang).toBe("zh-CN");
    expect(ccc?.engineLang).toBe("cmn-CN");
  });

  it("maps the iOS list with WebKit's names and identifiers, all on the device", () => {
    const thomas = IOS.find((voice) => voice.voiceURI === "com.apple.voice.enhanced.fr-FR.Thomas");
    expect(thomas).toMatchObject({ name: "Thomas (Enhanced)", lang: "fr-FR", localService: true, default: false, engine: "ios" });
    expect(IOS).toHaveLength(IOS_NATIVE_VOICES.length);
  });

  it("drops what is not a voice without moving the others' index, and never throws on a strange answer", () => {
    const voices = toNativeVoices(
      [null, { voiceURI: "", lang: "fr-FR" }, { voiceURI: "fr-fr-x-fra-local", lang: "fr-FR", localService: true }, 42],
      "android",
    );
    expect(voices.map((voice) => [voice.voiceURI, voice.index])).toEqual([["fr-fr-x-fra-local", 2]]);
    expect(toNativeVoices(undefined, "ios")).toEqual([]);
    expect(toNativeVoices({ voices: [] }, "android")).toEqual([]);
    expect(isNativeVoice(voices[0])).toBe(true);
    expect(isNativeVoice({ name: "Thomas", lang: "fr-FR", voiceURI: "x", localService: true })).toBe(false);
    expect(isNativeVoice(null)).toBe(false);
  });
});

describe("ranking of the Android voices", () => {
  it("online: the engine's voice, then the device's voices of the region, its network voices only after them", () => {
    expect(ids(rankVoices(ANDROID, "fr-FR"))).toEqual([
      "fr-FR-language",
      "fr-fr-x-fra-local",
      "fr-fr-x-frb-local",
      "fr-fr-x-frc-local",
      "fr-fr-x-frd-local",
      "fr-fr-x-vlf-local",
      "fr-fr-x-fra-network",
      "fr-fr-x-frb-network",
      "fr-fr-x-frc-network",
      "fr-fr-x-frd-network",
      "fr-fr-x-vlf-network",
      "fr-CA-language",
      "fr-ca-x-caa-local",
      "fr-ca-x-cab-local",
      "fr-ca-x-cac-local",
      "fr-ca-x-cad-local",
      "fr-ca-x-caa-network",
      "fr-ca-x-cab-network",
      "fr-ca-x-cac-network",
      "fr-ca-x-cad-network",
    ]);
  });

  it("offline: every voice of the device before any network voice (a run can lose the connection)", () => {
    const ranked = ids(rankVoices(ANDROID, "fr-FR", { offline: true }));
    expect(ranked.slice(0, 11)).toEqual([
      "fr-FR-language",
      "fr-fr-x-fra-local",
      "fr-fr-x-frb-local",
      "fr-fr-x-frc-local",
      "fr-fr-x-frd-local",
      "fr-fr-x-vlf-local",
      "fr-CA-language",
      "fr-ca-x-caa-local",
      "fr-ca-x-cab-local",
      "fr-ca-x-cac-local",
      "fr-ca-x-cad-local",
    ]);
    expect(ranked.slice(11).every((id) => id.endsWith("-network"))).toBe(true);
  });

  it("finds the voices of every app language: region first, never Cantonese for Chinese, any Arabic", () => {
    expect(ids(rankVoices(ANDROID, "en-US")).slice(0, 2)).toEqual(["en-US-language", "en-us-x-iob-local"]);
    expect(ids(rankVoices(ANDROID, "en-US")).indexOf("en-GB-language")).toBeGreaterThan(ids(rankVoices(ANDROID, "en-US")).indexOf("en-us-x-tpf-network"));
    expect(ids(rankVoices(ANDROID, "es-ES"))[0]).toBe("es-ES-language");
    expect(ids(rankVoices(ANDROID, "pt-PT")).slice(0, 3)).toEqual(["pt-PT-language", "pt-pt-x-jfb-local", "pt-pt-x-pmj-local"]);
    expect(ids(rankVoices(ANDROID, "ru-RU"))[0]).toBe("ru-RU-language");
    expect(ids(rankVoices(ANDROID, "zh-CN"))).toEqual([
      "zh-CN-language",
      "cmn-cn-x-ccc-local",
      "cmn-cn-x-ccd-local",
      "cmn-cn-x-ccc-network",
      "cmn-cn-x-ccd-network",
      "zh-TW-language",
      "cmn-tw-x-ctc-local",
      "cmn-tw-x-ctc-network",
    ]);
    expect(ids(rankVoices(ANDROID, "ar-SA"))).toEqual([
      "ar-language",
      "ar-xa-x-arc-local",
      "ar-xa-x-ard-local",
      "ar-xa-x-arc-network",
      "ar-xa-x-ard-network",
    ]);
  });
});

describe("ranking of the iOS voices", () => {
  it("puts the downloaded Premium and Enhanced voices first in their region, like Safari, never Eloquence or novelty", () => {
    expect(rankVoices(IOS, "fr-FR").map((voice) => voice.name)).toEqual(["Thomas (Enhanced)", "Thomas", "Amélie (Premium)", "Amélie"]);
    const english = rankVoices(IOS, "en-US").map((voice) => voice.name);
    expect(english.slice(0, 2)).toEqual(["Samantha (Enhanced)", "Samantha"]);
    expect(english).not.toContain("Zarvox");
    expect(english.some((name) => name.startsWith("Eddy"))).toBe(false);
  });
});

describe("labels of the native voices", () => {
  it("names the Android voices by language and number, the same number for a speaker's local and network voice", () => {
    expect(voiceLabels(rankVoices(ANDROID, "fr-FR"), FR_LABELS)).toEqual([
      "Français (France) – voix par défaut",
      "Français (France) – voix 1",
      "Français (France) – voix 2",
      "Français (France) – voix 3",
      "Français (France) – voix 4",
      "Français (France) – voix 5",
      "Français (France) – voix 1 (en ligne)",
      "Français (France) – voix 2 (en ligne)",
      "Français (France) – voix 3 (en ligne)",
      "Français (France) – voix 4 (en ligne)",
      "Français (France) – voix 5 (en ligne)",
      "Français (Canada) – voix par défaut",
      "Français (Canada) – voix 1",
      "Français (Canada) – voix 2",
      "Français (Canada) – voix 3",
      "Français (Canada) – voix 4",
      "Français (Canada) – voix 1 (en ligne)",
      "Français (Canada) – voix 2 (en ligne)",
      "Français (Canada) – voix 3 (en ligne)",
      "Français (Canada) – voix 4 (en ligne)",
    ]);
  });

  it("keeps a voice's number when the order changes (offline), and names a region that is not a place by its language", () => {
    const offline = rankVoices(ANDROID, "fr-FR", { offline: true });
    const labels = voiceLabels(offline, FR_LABELS);
    expect(labels[offline.findIndex((voice) => voice.voiceURI === "fr-fr-x-frd-network")]).toBe("Français (France) – voix 4 (en ligne)");
    const arabic = { ...FR_LABELS, language: "ar-SA", locale: "ar" };
    expect(voiceLabels(rankVoices(ANDROID, "ar-SA"), arabic)).toEqual([
      "العربية – voix par défaut",
      "العربية – voix 1",
      "العربية – voix 2",
      "العربية – voix 1 (en ligne)",
      "العربية – voix 2 (en ligne)",
    ]);
    const chinese = { ...FR_LABELS, language: "zh-CN", locale: "zh-CN" };
    expect(voiceLabels(rankVoices(ANDROID, "zh-CN"), chinese).slice(0, 2)).toEqual(["中文（中国） – voix par défaut", "中文（中国） – voix 1"]);
  });

  it("without the Android words, still never shows an engine id", () => {
    const { android: _android, ...plain } = FR_LABELS;
    const labels = voiceLabels(rankVoices(ANDROID, "fr-FR").slice(0, 3), plain);
    expect(labels).toEqual(["Français (France) 1", "Français (France) 2", "Français (France) 3"]);
  });

  it("names the iOS voices as in Safari, without repeating the quality AVSpeech already gives", () => {
    expect(voiceLabels(rankVoices(IOS, "fr-FR"), FR_LABELS)).toEqual([
      "Thomas (Enhanced)",
      "Thomas",
      "Amélie (Premium) – Canada",
      "Amélie – Canada",
    ]);
  });

  it("tells the speakers of an engine apart from their id", () => {
    expect(androidVoiceVariant("fr-fr-x-frd-local")).toBe("frd");
    expect(androidVoiceVariant("fr-fr-x-frd-network")).toBe("frd");
    expect(androidVoiceVariant("cmn-cn-x-ccc-local")).toBe("ccc");
    expect(androidVoiceVariant("en-us-x-sfg#male_1-local")).toBe("sfg#male_1");
    // Another engine's ids (Samsung's style)
    expect(androidVoiceVariant("fr-FR-SMTf00")).toBe("smtf00");
    expect(androidVoiceVariant("fr-FR-language")).toBeNull();
    const numbers = androidVoiceNumbers(ANDROID);
    const number = (id: string) => numbers.get(ANDROID.find((voice) => voice.voiceURI === id) as NativeVoice);
    expect([number("fr-fr-x-fra-local"), number("fr-fr-x-vlf-network"), number("fr-ca-x-caa-local"), number("fr-FR-language")]).toEqual([
      1,
      5,
      1,
      undefined,
    ]);
    // iOS voices are never numbered this way
    expect(androidVoiceNumbers(IOS).size).toBe(0);
  });
});
