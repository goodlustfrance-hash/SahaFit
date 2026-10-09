import { afterEach, describe, expect, it, vi } from "vitest";

import { IOS_VOICES, IOS_VOICES_DOWNLOADED, WINDOWS_CHROME_VOICES, WINDOWS_EDGE_VOICES } from "./test-utils/voice-lists";
import { createBrokenStorage, installFakeSpeech } from "./test-utils/fake-speech";
import {
  cancelSpeech,
  chosenVoice,
  forgetPageVoiceChoices,
  onVoicesChanged,
  primeSpeech,
  rankedVoices,
  rememberVoice,
  savedVoiceId,
  speak,
  speechLanguage,
} from "./speech";

afterEach(() => {
  vi.unstubAllGlobals();
  forgetPageVoiceChoices();
});

describe("speechLanguage", () => {
  it("maps every app locale to its speech language", () => {
    expect(speechLanguage("fr")).toBe("fr-FR");
    expect(speechLanguage("pt")).toBe("pt-PT");
    expect(speechLanguage("zh-CN")).toBe("zh-CN");
    expect(speechLanguage("ar")).toBe("ar-SA");
    expect(speechLanguage("fr-BE")).toBe("fr-FR");
    expect(speechLanguage(null)).toBe("fr-FR");
    expect(speechLanguage("de")).toBe("de");
  });
});

describe("speak", () => {
  it("speaks with the best installed voice, at a natural rate and pitch, after cancelling what was being said", () => {
    const { synthesis } = installFakeSpeech({ voices: IOS_VOICES_DOWNLOADED });
    expect(speak("Allez !", "fr-FR")).toBe(true);
    expect(synthesis.calls).toEqual(["cancel", "speak:Allez !"]);
    const [utterance] = synthesis.spoken;
    expect(utterance.voice?.voiceURI).toBe("com.apple.voice.enhanced.fr-FR.Audrey");
    expect(utterance.lang).toBe("fr-FR");
    expect(utterance.rate).toBe(1);
    expect(utterance.pitch).toBe(1);
  });

  it("uses the voice chosen on this device, and the given rate", () => {
    const { synthesis, storage } = installFakeSpeech({ voices: IOS_VOICES_DOWNLOADED });
    storage?.setItem("sahafit.speech.voice.v1.fr", "com.apple.voice.compact.fr-CA.Amelie");
    speak("un, deux", "fr-FR", { rate: 1.1 });
    expect(synthesis.spoken[0].voice?.name).toBe("Amélie");
    // The voice's own language, so the engine never mixes a Canadian voice with a France accent request
    expect(synthesis.spoken[0].lang).toBe("fr-CA");
    expect(synthesis.spoken[0].rate).toBe(1.1);
  });

  it("falls back to the best voice when the saved one was removed from the device", () => {
    const { synthesis, storage } = installFakeSpeech({ voices: IOS_VOICES });
    storage?.setItem("sahafit.speech.voice.v1.fr", "com.apple.voice.enhanced.fr-FR.Audrey");
    speak("Repos", "fr-FR");
    expect(synthesis.spoken[0].voice?.name).toBe("Thomas");
  });

  it("speaks with the browser's default voice while the list is not loaded yet (Chrome, Android)", () => {
    const { synthesis } = installFakeSpeech({ voices: [] });
    expect(chosenVoice("fr-FR")).toBeUndefined();
    expect(speak("Go", "fr-FR")).toBe(true);
    expect(synthesis.spoken[0].voice).toBeNull();
    expect(synthesis.spoken[0].lang).toBe("fr-FR");
  });

  it("wakes an engine Chrome left paused", () => {
    const { synthesis } = installFakeSpeech({ voices: WINDOWS_CHROME_VOICES });
    synthesis.paused = true;
    speak("Go", "en-US");
    expect(synthesis.calls).toEqual(["cancel", "resume", "speak:Go"]);
  });

  it("does nothing, and says so, without speech synthesis or text", () => {
    expect(speak("Go", "fr-FR")).toBe(false);
    installFakeSpeech({ voices: IOS_VOICES });
    expect(speak("   ", "fr-FR")).toBe(false);
  });

  it("returns false instead of throwing when the engine fails", () => {
    const { synthesis } = installFakeSpeech({ voices: IOS_VOICES });
    synthesis.speak = () => {
      throw new Error("synthesis-failed");
    };
    expect(speak("Go", "fr-FR")).toBe(false);
  });
});

describe("network voices", () => {
  const SAVED_DENISE = ["sahafit.speech.voice.v1.fr", "Microsoft Denise Online (Natural) - French (France)"] as const;

  it("online, speaks with the most natural voice even when it is a network one", () => {
    const { synthesis } = installFakeSpeech({ voices: WINDOWS_EDGE_VOICES, offline: false });
    speak("Go", "fr-FR");
    expect(synthesis.spoken[0].voice?.name).toBe("Microsoft Denise Online (Natural) - French (France)");
  });

  it("offline, speaks with a voice of the device, also instead of a saved network voice", () => {
    const { synthesis } = installFakeSpeech({ voices: WINDOWS_CHROME_VOICES, offline: true });
    speak("Go", "fr-FR");
    expect(synthesis.spoken[0].voice?.name).toBe("Microsoft Hortense - French (France)");
    vi.unstubAllGlobals();

    const edge = installFakeSpeech({ voices: WINDOWS_EDGE_VOICES, offline: true });
    edge.storage?.setItem(...SAVED_DENISE);
    expect(chosenVoice("fr-FR")?.name).toBe("Microsoft Hortense - French (France)");
    // The choice is kept for when the connection is back
    expect(savedVoiceId("fr-FR")).toBe(SAVED_DENISE[1]);
  });

  it("says the text again with the device's best voice when the network voice fails", () => {
    const { synthesis } = installFakeSpeech({ voices: WINDOWS_CHROME_VOICES });
    const onFailure = vi.fn();
    expect(speak("Repos", "fr-FR", { rate: 1.1, onFailure })).toBe(true);
    expect(synthesis.spoken[0].voice?.name).toBe("Google français");
    synthesis.spoken[0].onerror?.({ error: "network" });
    expect(synthesis.spoken).toHaveLength(2);
    expect(synthesis.spoken[1].text).toBe("Repos");
    expect(synthesis.spoken[1].voice?.name).toBe("Microsoft Hortense - French (France)");
    expect(synthesis.spoken[1].rate).toBe(1.1);
    expect(onFailure).not.toHaveBeenCalled();
    // The device's voice fails too: only once, then the caller's fallback
    synthesis.spoken[1].onerror?.({ error: "synthesis-failed" });
    expect(synthesis.spoken).toHaveLength(2);
    expect(onFailure).toHaveBeenCalledTimes(1);
  });

  it("calls onFailure when the device has no voice of its own for the language", () => {
    const { synthesis } = installFakeSpeech({ voices: WINDOWS_CHROME_VOICES });
    const onFailure = vi.fn();
    speak("Vamos", "pt-PT", { onFailure });
    synthesis.spoken[0].onerror?.({ error: "synthesis-failed" });
    expect(synthesis.spoken).toHaveLength(1);
    expect(onFailure).toHaveBeenCalledTimes(1);
  });

  it("never retries a cue that was replaced or cancelled", () => {
    const { synthesis } = installFakeSpeech({ voices: WINDOWS_CHROME_VOICES });
    const onFailure = vi.fn();
    speak("Un", "fr-FR", { onFailure });
    synthesis.spoken[0].onerror?.({ error: "interrupted" });
    speak("Deux", "fr-FR", { onFailure });
    // The old cue's failure arrives after the new one started: the new one is not cut
    synthesis.spoken[0].onerror?.({ error: "network" });
    cancelSpeech();
    synthesis.spoken[1].onerror?.({ error: "network" });
    expect(synthesis.spoken.map((utterance) => utterance.text)).toEqual(["Un", "Deux"]);
    expect(onFailure).not.toHaveBeenCalled();
  });
});

describe("chosen voice", () => {
  it("is null when the device has no voice for the language", () => {
    installFakeSpeech({ voices: WINDOWS_CHROME_VOICES });
    expect(chosenVoice("ar-SA")).toBeNull();
    expect(rankedVoices("ar-SA")).toEqual([]);
  });

  it("keeps a choice for the page when the browser refuses to store it", () => {
    const { synthesis } = installFakeSpeech({ voices: IOS_VOICES, storage: createBrokenStorage() });
    expect(rememberVoice("fr-FR", "com.apple.voice.compact.fr-CA.Amelie")).toBe(false);
    expect(savedVoiceId("fr-FR")).toBe("com.apple.voice.compact.fr-CA.Amelie");
    speak("Go", "fr-FR");
    expect(synthesis.spoken[0].voice?.name).toBe("Amélie");
  });

  it("stores the choice on the device and forgets it with null", () => {
    const { storage } = installFakeSpeech({ voices: IOS_VOICES });
    expect(rememberVoice("fr-FR", "com.apple.voice.compact.fr-CA.Amelie")).toBe(true);
    expect(storage?.getItem("sahafit.speech.voice.v1.fr")).toBe("com.apple.voice.compact.fr-CA.Amelie");
    rememberVoice("fr-FR", null);
    expect(storage?.getItem("sahafit.speech.voice.v1.fr")).toBeNull();
    expect(chosenVoice("fr-FR")?.name).toBe("Thomas");
  });
});

describe("priming, cancelling and late voices", () => {
  it("primes with a silent utterance and asks for the voices", () => {
    const { synthesis } = installFakeSpeech({ voices: [] });
    const getVoices = vi.spyOn(synthesis, "getVoices");
    primeSpeech();
    expect(getVoices).toHaveBeenCalled();
    expect(synthesis.spoken).toHaveLength(1);
    expect(synthesis.spoken[0].volume).toBe(0);
  });

  it("cancels, and never throws without speech synthesis", () => {
    expect(() => cancelSpeech()).not.toThrow();
    expect(() => primeSpeech()).not.toThrow();
    const { synthesis } = installFakeSpeech();
    cancelSpeech();
    expect(synthesis.calls).toEqual(["cancel"]);
  });

  it("tells when the browser lists its voices late, until unsubscribed", () => {
    const { synthesis } = installFakeSpeech({ voices: [] });
    expect(rankedVoices("fr-FR")).toBeNull();
    const listener = vi.fn();
    const unsubscribe = onVoicesChanged(listener);
    synthesis.loadVoices(IOS_VOICES);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(rankedVoices("fr-FR")?.[0].name).toBe("Thomas");
    unsubscribe();
    expect(synthesis.listenerCount()).toBe(0);
    expect(onVoicesChanged(listener)).toBeTypeOf("function");
  });
});
