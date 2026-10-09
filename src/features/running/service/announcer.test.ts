import { afterEach, describe, expect, it, vi } from "vitest";

import { createAnnouncer, voiceLanguage } from "./announcer";

import {
  ANDROID_CHROME_VOICES,
  IOS_VOICES,
  IOS_VOICES_DOWNLOADED,
  WINDOWS_CHROME_VOICES,
} from "@/shared/lib/speech/test-utils/voice-lists";
import { ANDROID_NATIVE_VOICES, IOS_NATIVE_VOICES } from "@/shared/lib/speech/test-utils/native-voice-lists";
import { createFakeTts, flushPromises } from "@/shared/lib/speech/test-utils/fake-tts";
import { createMemoryStorage, installFakeSpeech } from "@/shared/lib/speech/test-utils/fake-speech";
import { forgetPageVoiceChoices, rememberVoice, setNativeSpeechEngine } from "@/shared/lib/speech/speech";

const SPOKEN = { voice: true, vibrate: false };

/** An AudioContext on the stubbed window; returns how many tones were played. */
function installFakeAudio() {
  let started = 0;
  const param = { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined };
  class FakeAudioContext {
    state = "running";
    currentTime = 0;
    destination = {};
    createOscillator() {
      return { type: "sine", frequency: param, connect: () => undefined, start: () => void started++, stop: () => undefined };
    }
    createGain() {
      return { gain: param, connect: () => undefined };
    }
  }
  Object.assign(window, { AudioContext: FakeAudioContext });
  return () => started;
}

afterEach(() => {
  setNativeSpeechEngine(undefined);
  vi.unstubAllGlobals();
  forgetPageVoiceChoices();
});

describe("announcer voice", () => {
  it("speaks with the voice chosen on this device for the page language", () => {
    const { synthesis, storage } = installFakeSpeech({ voices: IOS_VOICES_DOWNLOADED, lang: "fr" });
    storage?.setItem("sahafit.speech.voice.v1.fr", "com.apple.voice.premium.fr-CA.Amelie");
    createAnnouncer().announce("Kilomètre 1", SPOKEN);
    expect(synthesis.spoken.map((utterance) => utterance.text)).toEqual(["Kilomètre 1"]);
    expect(synthesis.spoken[0].voice?.voiceURI).toBe("com.apple.voice.premium.fr-CA.Amelie");
    expect(synthesis.spoken[0].rate).toBe(1);
    expect(synthesis.spoken[0].pitch).toBe(1);
  });

  it("follows a choice made on the page (the voice chooser) without a reload", () => {
    const { synthesis } = installFakeSpeech({ voices: IOS_VOICES_DOWNLOADED, lang: "fr" });
    const announcer = createAnnouncer();
    announcer.announce("Un", SPOKEN);
    rememberVoice("fr-FR", "com.apple.voice.compact.fr-FR.Thomas");
    announcer.announce("Deux", SPOKEN);
    expect(synthesis.spoken.map((utterance) => utterance.voice?.voiceURI)).toEqual([
      "com.apple.voice.enhanced.fr-FR.Audrey",
      "com.apple.voice.compact.fr-FR.Thomas",
    ]);
  });

  it("uses the best voice instead of the first one listed when nothing was chosen", () => {
    // Before: the first voice matching the language, here an Eloquence voice on iOS and the Windows voice on Chrome
    const ios = installFakeSpeech({ voices: IOS_VOICES, lang: "fr" });
    createAnnouncer().announce("Pause", SPOKEN);
    expect(ios.synthesis.spoken[0].voice?.name).toBe("Thomas");
    vi.unstubAllGlobals();

    const chrome = installFakeSpeech({ voices: WINDOWS_CHROME_VOICES, lang: "en" });
    createAnnouncer().announce("Lap 1", SPOKEN);
    expect(chrome.synthesis.spoken[0].voice?.name).toBe("Google US English");
  });

  it("replaces an announcement still being spoken", () => {
    const { synthesis } = installFakeSpeech({ voices: ANDROID_CHROME_VOICES, lang: "pt" });
    const announcer = createAnnouncer();
    announcer.announce("Volta 1", SPOKEN);
    announcer.announce("Volta 2", SPOKEN);
    expect(synthesis.calls).toEqual(["cancel", "speak:Volta 1", "cancel", "speak:Volta 2"]);
    expect(synthesis.spoken[1].voice?.name).toBe("português Portugal");
  });

  it("is unavailable, and silent, without a voice for the page language", () => {
    const { synthesis } = installFakeSpeech({ voices: WINDOWS_CHROME_VOICES, lang: "ar" });
    const announcer = createAnnouncer();
    expect(announcer.available()).toBe(false);
    expect(announcer.available("fr")).toBe(true);
    announcer.announce("لفة 1", SPOKEN);
    expect(synthesis.spoken).toEqual([]);
  });

  it("stays available while the voice list loads, and speaks with the default voice then", () => {
    const { synthesis } = installFakeSpeech({ voices: [], lang: "fr" });
    const announcer = createAnnouncer();
    expect(announcer.available()).toBe(true);
    announcer.announce("Go", SPOKEN);
    expect(synthesis.spoken[0].voice).toBeNull();
    expect(synthesis.spoken[0].lang).toBe("fr-FR");
  });

  it("does not speak with the voice off, primes speech on unlock and cancels", () => {
    const { synthesis } = installFakeSpeech({ voices: IOS_VOICES, lang: "fr" });
    const announcer = createAnnouncer();
    announcer.announce("Go", { voice: false, vibrate: false });
    expect(synthesis.spoken).toEqual([]);
    announcer.unlock();
    expect(synthesis.spoken).toHaveLength(1);
    expect(synthesis.spoken[0].volume).toBe(0);
    announcer.cancel();
    expect(synthesis.calls.at(-1)).toBe("cancel");
  });

  it("beeps when the voice fails after it was handed to the engine, and no voice of the device can say it", () => {
    const { synthesis } = installFakeSpeech({ voices: WINDOWS_CHROME_VOICES, lang: "pt" });
    const tones = installFakeAudio();
    const announcer = createAnnouncer();
    announcer.announce("Volta 1", SPOKEN);
    expect(tones()).toBe(0);
    synthesis.spoken[0].onerror?.({ error: "network" });
    expect(tones()).toBe(1);
  });

  it("maps the app locales to speech languages", () => {
    expect(voiceLanguage("fr")).toBe("fr-FR");
    expect(voiceLanguage("zh-CN")).toBe("zh-CN");
    expect(voiceLanguage(undefined)).toBe("fr-FR");
  });
});

describe("announcer in the store apps (the phone's own engine)", () => {
  /** The Android app: no speechSynthesis in its web view, the text-to-speech plugin instead. */
  function androidApp(voices = ANDROID_NATIVE_VOICES) {
    vi.stubGlobal("window", { localStorage: createMemoryStorage() });
    vi.stubGlobal("document", { documentElement: { lang: "fr" } });
    const tts = createFakeTts(voices);
    setNativeSpeechEngine({ platform: "android", tts });
    return tts;
  }

  it("speaks through the plugin with the device's best voice, listed at the start tap", async () => {
    const tts = androidApp();
    const tones = installFakeAudio();
    const announcer = createAnnouncer();
    announcer.unlock();
    await flushPromises();
    expect(tts.calls).toEqual(["getSupportedVoices"]);
    announcer.announce("Kilomètre 1", SPOKEN);
    expect(tts.cues.map((cue) => cue.options.text)).toEqual(["Kilomètre 1"]);
    expect(tts.cues[0].options.voice).toBe(ANDROID_NATIVE_VOICES.findIndex((voice) => voice.voiceURI === "fr-FR-language"));
    announcer.cancel();
    expect(tts.calls.at(-1)).toBe("stop");
    expect(tones()).toBe(0);
  });

  it("beeps when the engine fails later (no voice data for the language), without having waited for it", async () => {
    const tts = androidApp();
    const tones = installFakeAudio();
    const announcer = createAnnouncer();
    announcer.announce("Kilomètre 1", SPOKEN);
    // announce() returned at once: the cue is with the engine, nothing played yet
    expect(tts.cues).toHaveLength(1);
    expect(tones()).toBe(0);
    tts.cues[0].reject("This language is not supported.");
    await flushPromises();
    expect(tones()).toBe(1);
  });

  it("never beeps when the caller has its own sound for the cue (fallbackBeep: false)", async () => {
    const tts = androidApp();
    const tones = installFakeAudio();
    const announcer = createAnnouncer();
    announcer.announce("Burpees", { ...SPOKEN, fallbackBeep: false });
    tts.cues[0].reject("This language is not supported.");
    await flushPromises();
    tts.speaking = "throw";
    announcer.announce("Repos", { ...SPOKEN, fallbackBeep: false });
    announcer.announce(null, { ...SPOKEN, fallbackBeep: false });
    expect(tones()).toBe(0);
  });

  it("beeps at once when the bridge throws, or when the engine has no voice for the language", async () => {
    const tts = androidApp();
    const tones = installFakeAudio();
    tts.speaking = "throw";
    const announcer = createAnnouncer();
    announcer.announce("Kilomètre 1", SPOKEN);
    expect(tones()).toBe(1);

    setNativeSpeechEngine({ platform: "ios", tts: createFakeTts(IOS_NATIVE_VOICES.filter((voice) => !voice.lang.startsWith("ar"))) });
    vi.stubGlobal("document", { documentElement: { lang: "ar" } });
    announcer.unlock();
    await flushPromises();
    expect(announcer.available()).toBe(false);
    announcer.announce("لفة 1", SPOKEN);
    expect(tones()).toBe(2);
  });
});
