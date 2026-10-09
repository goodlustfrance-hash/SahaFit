import type { TTSOptions } from "@capacitor-community/text-to-speech";
import type { NativeTts } from "../native-engine";
import type { PluginVoice } from "./native-voice-lists";

/** A spoken cue the fake plugin received, which a test settles as the engine would. */
export interface FakeCue {
  options: TTSOptions;
  /** The engine finished it (iOS also resolves a cue replaced by a newer one). */
  resolve(): void;
  /** The engine failed it ("Failed to read text.", "This language is not supported."…). */
  reject(message?: string): void;
}

export interface FakeTts extends NativeTts {
  voices: PluginVoice[];
  /** Every call in order: "getSupportedVoices", "speak:<text>", "stop". */
  calls: string[];
  cues: FakeCue[];
  /** Next getSupportedVoices() answer: the list (default), a rejection, or a synchronous throw. */
  listing: "ok" | "reject" | "throw";
  /** Next speak() behaviour: a pending promise (default) or a synchronous throw. */
  speaking: "pending" | "throw";
}

/** The text-to-speech plugin as the speech module calls it (Capacitor bridge left out). */
export function createFakeTts(voices: PluginVoice[] = []): FakeTts {
  const tts: FakeTts = {
    voices,
    calls: [],
    cues: [],
    listing: "ok",
    speaking: "pending",
    getSupportedVoices() {
      tts.calls.push("getSupportedVoices");
      if (tts.listing === "throw") throw new Error("bridge gone");
      if (tts.listing === "reject") return Promise.reject(new Error("Not yet initialized or not available on this device."));
      return Promise.resolve({ voices: tts.voices.map((voice) => ({ ...voice })) });
    },
    speak(options) {
      tts.calls.push(`speak:${options.text}`);
      if (tts.speaking === "throw") throw new Error("bridge gone");
      return new Promise<void>((resolve, reject) => {
        tts.cues.push({ options, resolve, reject: (message = "Failed to read text.") => reject(new Error(message)) });
      });
    },
    stop() {
      tts.calls.push("stop");
      return Promise.resolve();
    },
  };
  return tts;
}

/** Lets the plugin's promises settle (a few microtask turns). */
export const flushPromises = async () => {
  for (let turn = 0; turn < 5; turn++) await Promise.resolve();
};
