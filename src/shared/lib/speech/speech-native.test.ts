import { afterEach, describe, expect, it, vi } from "vitest";

import { IOS_VOICES } from "./test-utils/voice-lists";
import { ANDROID_NATIVE_FRENCH_LOCAL, ANDROID_NATIVE_VOICES, IOS_NATIVE_VOICES } from "./test-utils/native-voice-lists";
import { createFakeTts, flushPromises } from "./test-utils/fake-tts";
import { createMemoryStorage, installFakeSpeech } from "./test-utils/fake-speech";
import {
  canSpeak,
  cancelSpeech,
  chosenVoice,
  forgetPageVoiceChoices,
  nativeVoicesFailed,
  onVoicesChanged,
  primeSpeech,
  rankedVoices,
  refreshVoices,
  rememberVoice,
  setNativeSpeechEngine,
  speak,
  speechEngine,
} from "./speech";

import type { PluginVoice } from "./test-utils/native-voice-lists";
import type { FakeTts } from "./test-utils/fake-tts";

const indexOf = (list: PluginVoice[], voiceURI: string) => list.findIndex((voice) => voice.voiceURI === voiceURI);

/** The Android app: a web view without speechSynthesis, the plugin's engine. */
function androidApp(voices: PluginVoice[] = ANDROID_NATIVE_VOICES, options: { offline?: boolean } = {}) {
  const storage = createMemoryStorage();
  vi.stubGlobal("window", { localStorage: storage });
  vi.stubGlobal("document", { documentElement: { lang: "fr" } });
  if (options.offline !== undefined) vi.stubGlobal("navigator", { onLine: !options.offline });
  const tts = createFakeTts(voices);
  setNativeSpeechEngine({ platform: "android", tts });
  return { tts, storage };
}

/** The iOS app: the WKWebView has speechSynthesis, but the plugin's engine speaks. */
function iosApp(voices: PluginVoice[] = IOS_NATIVE_VOICES) {
  const web = installFakeSpeech({ voices: IOS_VOICES });
  const tts = createFakeTts(voices);
  setNativeSpeechEngine({ platform: "ios", tts });
  return { tts, synthesis: web.synthesis, storage: web.storage };
}

/** Lists the voices (the first call asks the plugin, which answers asynchronously). */
async function listed(tts: FakeTts, language = "fr-FR") {
  expect(rankedVoices(language)).toBeNull();
  await flushPromises();
  expect(tts.calls).toContain("getSupportedVoices");
  return rankedVoices(language) ?? [];
}

afterEach(() => {
  setNativeSpeechEngine(undefined);
  vi.unstubAllGlobals();
  forgetPageVoiceChoices();
});

describe("native engine of the store apps", () => {
  it("speaks in the Android app, whose web view has no speechSynthesis", async () => {
    const { tts } = androidApp();
    expect(speechEngine()).toBe("android");
    expect(canSpeak()).toBe(true);
    const ranked = await listed(tts);
    expect(ranked[0].voiceURI).toBe("fr-FR-language");
    expect(speak("Kilomètre 1", "fr-FR")).toBe(true);
    expect(tts.cues[0].options).toEqual({
      text: "Kilomètre 1",
      lang: "fr-FR",
      rate: 1,
      pitch: 1,
      volume: 1,
      voice: indexOf(ANDROID_NATIVE_VOICES, "fr-FR-language"),
      queueStrategy: 0,
    });
  });

  it("speaks through the plugin in the iOS app, not through the web view's speechSynthesis, with the downloaded voice", async () => {
    const { tts, synthesis } = iosApp();
    expect(speechEngine()).toBe("ios");
    await listed(tts);
    speak("Allez !", "fr-FR");
    expect(tts.cues[0].options.voice).toBe(indexOf(IOS_NATIVE_VOICES, "com.apple.voice.enhanced.fr-FR.Thomas"));
    expect(tts.cues[0].options.lang).toBe("fr-FR");
    // The Canadian voice is asked with its own language
    rememberVoice("fr-FR", "com.apple.voice.premium.fr-CA.Amelie");
    speak("Repos", "fr-FR");
    expect(tts.cues[1].options).toMatchObject({
      lang: "fr-CA",
      rate: 1,
      voice: indexOf(IOS_NATIVE_VOICES, "com.apple.voice.premium.fr-CA.Amelie"),
    });
    primeSpeech();
    cancelSpeech();
    expect(synthesis.calls).toEqual([]);
    expect(synthesis.spoken).toEqual([]);
  });

  it("gives the iOS plugin the rate that sounds like WebKit's, and Android's engine the rate as it is", async () => {
    // The plugin maps r >= 1 to AVSpeechUtterance's 0.4 + 0.1 r, WebKit to 0.5 r: 1.1 must reach it as 1.5 (→ 0.55)
    const ios = iosApp().tts;
    speak("Un deux", "fr-FR", { rate: 1.1 });
    speak("Un deux", "fr-FR", { rate: 1.2 });
    speak("Un deux", "fr-FR");
    speak("Un deux", "fr-FR", { rate: 0.8 });
    expect(ios.cues.map((cue) => cue.options.rate)).toEqual([1.5, 2, 1, 0.8].map((rate) => expect.closeTo(rate, 10)));
    const plugin = (rate: number) => (rate >= 1 ? 0.1 * rate + 0.4 : rate * 0.5);
    const webkit = (rate: number) => 0.5 * rate;
    for (const [index, rate] of [1.1, 1.2, 1, 0.8].entries()) {
      expect(plugin(ios.cues[index].options.rate ?? 1)).toBeCloseTo(webkit(rate), 10);
    }

    setNativeSpeechEngine(undefined);
    const android = androidApp().tts;
    speak("Un deux", "fr-FR", { rate: 1.1 });
    expect(android.cues[0].options.rate).toBe(1.1);
  });

  it("keeps a choice saved with Safari's engine in the iOS app: the identifiers are the same", async () => {
    const { tts, storage } = iosApp();
    storage?.setItem("sahafit.speech.voice.v1.fr", "com.apple.voice.compact.fr-CA.Amelie");
    await listed(tts);
    expect(chosenVoice("fr-FR")?.name).toBe("Amélie");
    speak("Go", "fr-FR");
    expect(tts.cues[0].options.voice).toBe(indexOf(IOS_NATIVE_VOICES, "com.apple.voice.compact.fr-CA.Amelie"));
  });

  it("remembers an Android voice by its engine id, per device and language", async () => {
    const { tts, storage } = androidApp();
    await listed(tts);
    expect(rememberVoice("fr-FR", "fr-fr-x-frd-local")).toBe(true);
    expect(storage.getItem("sahafit.speech.voice.v1.fr")).toBe("fr-fr-x-frd-local");
    speak("Repos", "fr-FR");
    expect(tts.cues[0].options.voice).toBe(indexOf(ANDROID_NATIVE_VOICES, "fr-fr-x-frd-local"));
    // A removed voice: back to the best one
    rememberVoice("fr-FR", "fr-fr-x-zzz-local");
    speak("Go", "fr-FR");
    expect(tts.cues[1].options.voice).toBe(indexOf(ANDROID_NATIVE_VOICES, "fr-FR-language"));
  });

  it("offline, a saved network voice gives way to the device's best voice", async () => {
    const { tts } = androidApp(ANDROID_NATIVE_VOICES, { offline: true });
    await listed(tts);
    rememberVoice("fr-FR", "fr-fr-x-frd-network");
    expect(chosenVoice("fr-FR")?.voiceURI).toBe("fr-FR-language");
  });

  it("speaks with the engine's default voice for the language while the list is not known yet", () => {
    const { tts } = androidApp();
    expect(chosenVoice("fr-FR")).toBeUndefined();
    expect(speak("Go", "fr-FR")).toBe(true);
    expect(tts.cues[0].options).toEqual({ text: "Go", lang: "fr-FR", rate: 1, pitch: 1, volume: 1, queueStrategy: 0 });
  });

  it("hands a new cue to the engine at once, the engine replacing the old one (Flush), and stops on cancel", async () => {
    const { tts } = androidApp();
    await listed(tts);
    speak("Un", "fr-FR");
    speak("Deux", "fr-FR");
    cancelSpeech();
    expect(tts.calls.filter((call) => call !== "getSupportedVoices")).toEqual(["speak:Un", "speak:Deux", "stop"]);
    expect(tts.cues.every((cue) => cue.options.queueStrategy === 0)).toBe(true);
  });

  it("needs no priming: the start only lists the voices again (a voice installed since is used)", async () => {
    const { tts } = androidApp(ANDROID_NATIVE_FRENCH_LOCAL);
    await listed(tts);
    tts.voices = ANDROID_NATIVE_VOICES;
    const listener = vi.fn();
    const unsubscribe = onVoicesChanged(listener);
    primeSpeech();
    await flushPromises();
    expect(tts.calls.filter((call) => call === "getSupportedVoices")).toHaveLength(2);
    expect(tts.cues).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(rankedVoices("fr-FR")?.some((voice) => voice.voiceURI === "fr-fr-x-fra-network")).toBe(true);
    unsubscribe();
    refreshVoices();
    await flushPromises();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("an engine with no voice at all: no voice for the language (the cues beep)", async () => {
    const { tts } = androidApp([]);
    expect(await listed(tts)).toEqual([]);
    expect(chosenVoice("fr-FR")).toBeNull();
  });
});

describe("native engine failures", () => {
  it("says it again with the device's best voice when a network voice fails, then calls onFailure once", async () => {
    const { tts } = androidApp();
    await listed(tts);
    rememberVoice("fr-FR", "fr-fr-x-frd-network");
    const onFailure = vi.fn();
    expect(speak("Repos", "fr-FR", { rate: 1.1, onFailure })).toBe(true);
    tts.cues[0].reject();
    await flushPromises();
    expect(tts.cues).toHaveLength(2);
    expect(tts.cues[1].options).toMatchObject({ text: "Repos", rate: 1.1, voice: indexOf(ANDROID_NATIVE_VOICES, "fr-FR-language") });
    expect(onFailure).not.toHaveBeenCalled();
    tts.cues[1].reject("This language is not supported.");
    await flushPromises();
    expect(tts.cues).toHaveLength(2);
    expect(onFailure).toHaveBeenCalledTimes(1);
  });

  it("calls onFailure at once when a voice of the device fails (voice data missing, engine not ready)", async () => {
    const { tts } = androidApp();
    await listed(tts);
    const onFailure = vi.fn();
    speak("Go", "fr-FR", { onFailure });
    tts.cues[0].reject("This language is not supported.");
    await flushPromises();
    expect(tts.cues).toHaveLength(1);
    expect(onFailure).toHaveBeenCalledTimes(1);
  });

  it("never reports a cue replaced or cancelled since, nor a finished one", async () => {
    const { tts } = iosApp();
    await listed(tts);
    const onFailure = vi.fn();
    speak("Un", "fr-FR", { onFailure });
    speak("Deux", "fr-FR", { onFailure });
    tts.cues[0].reject();
    tts.cues[1].resolve();
    speak("Trois", "fr-FR", { onFailure });
    cancelSpeech();
    tts.cues[2].reject();
    await flushPromises();
    expect(tts.cues.map((cue) => cue.options.text)).toEqual(["Un", "Deux", "Trois"]);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it("returns false instead of throwing when the bridge throws, and survives a stop that throws", async () => {
    const { tts } = androidApp();
    await listed(tts);
    tts.speaking = "throw";
    expect(speak("Go", "fr-FR")).toBe(false);
    tts.stop = () => {
      throw new Error("bridge gone");
    };
    expect(() => cancelSpeech()).not.toThrow();
    tts.stop = () => Promise.reject(new Error("Not yet initialized"));
    expect(() => cancelSpeech()).not.toThrow();
    await flushPromises();
  });

  it("keeps the list unknown when listing fails, still speaks with the default voice, and lists again later", async () => {
    const { tts } = androidApp();
    tts.listing = "reject";
    expect(rankedVoices("fr-FR")).toBeNull();
    await flushPromises();
    expect(chosenVoice("fr-FR")).toBeUndefined();
    expect(speak("Go", "fr-FR")).toBe(true);
    expect(tts.cues[0].options.voice).toBeUndefined();
    tts.listing = "throw";
    expect(() => refreshVoices()).not.toThrow();
    tts.listing = "ok";
    refreshVoices();
    await flushPromises();
    expect(rankedVoices("fr-FR")?.[0].voiceURI).toBe("fr-FR-language");
  });

  it("asks again when the engine never answered (after 10 s), and takes only the latest answer", async () => {
    vi.useFakeTimers({ now: 0, toFake: ["Date"] });
    try {
      const { tts } = androidApp();
      const answers: Array<(value: { voices: PluginVoice[] }) => void> = [];
      tts.getSupportedVoices = () => new Promise((resolve) => answers.push(resolve as (value: { voices: PluginVoice[] }) => void));
      refreshVoices();
      refreshVoices();
      expect(answers).toHaveLength(1);
      vi.setSystemTime(10_001);
      refreshVoices();
      expect(answers).toHaveLength(2);
      answers[1]({ voices: ANDROID_NATIVE_FRENCH_LOCAL });
      await flushPromises();
      // The abandoned request answers late, with a list that is not the device's any more
      answers[0]({ voices: ANDROID_NATIVE_VOICES });
      await flushPromises();
      const ranked = rankedVoices("fr-FR") ?? [];
      expect(ranked).toHaveLength(ANDROID_NATIVE_FRENCH_LOCAL.length);
      expect(ranked.every((voice) => voice.localService)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("says when the engine cannot list its voices (Android without a working engine), until a list comes", async () => {
    const { tts } = androidApp();
    tts.listing = "reject";
    expect(nativeVoicesFailed()).toBe(false);
    rankedVoices("fr-FR");
    // Still waiting for the first answer
    expect(nativeVoicesFailed()).toBe(false);
    await flushPromises();
    expect(nativeVoicesFailed()).toBe(true);
    tts.listing = "throw";
    refreshVoices();
    expect(nativeVoicesFailed()).toBe(true);
    tts.listing = "ok";
    refreshVoices();
    await flushPromises();
    expect(nativeVoicesFailed()).toBe(false);
    // A list known, then one failed request: the known list stays in use
    tts.listing = "reject";
    refreshVoices();
    await flushPromises();
    expect(nativeVoicesFailed()).toBe(false);
    expect(rankedVoices("fr-FR")?.[0].voiceURI).toBe("fr-FR-language");
  });

  it("never reports a listing failure on the website", () => {
    installFakeSpeech({ voices: IOS_VOICES });
    setNativeSpeechEngine(null);
    expect(nativeVoicesFailed()).toBe(false);
  });

  it("does not ask the engine again at every cue while its list is unknown", async () => {
    const { tts } = androidApp();
    tts.listing = "reject";
    for (let cue = 0; cue < 5; cue++) {
      chosenVoice("fr-FR");
      await flushPromises();
    }
    expect(tts.calls.filter((call) => call === "getSupportedVoices")).toHaveLength(1);
  });
});
