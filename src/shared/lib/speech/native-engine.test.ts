import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { IOS_VOICES } from "./test-utils/voice-lists";
import { ANDROID_NATIVE_VOICES } from "./test-utils/native-voice-lists";
import { createFakeTts, flushPromises } from "./test-utils/fake-tts";
import { createMemoryStorage, installFakeSpeech } from "./test-utils/fake-speech";
import { TTS_PLUGIN, findNativeSpeech } from "./native-engine";

import type { NativePlatform } from "@/shared/lib/native/native-app";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("finding the app's engine", () => {
  const lookup = (platform: NativePlatform | null, hasPlugin: boolean) => {
    const tts = createFakeTts();
    const register = vi.fn(() => tts);
    const pluginAvailable = vi.fn((name: string) => hasPlugin && name === TTS_PLUGIN);
    return { engine: findNativeSpeech({ platform: () => platform, pluginAvailable, register }), tts, register, pluginAvailable };
  };

  it("is the plugin in the iOS and the Android app built with it", () => {
    const ios = lookup("ios", true);
    expect(ios.engine).toEqual({ platform: "ios", tts: ios.tts });
    expect(ios.pluginAvailable).toHaveBeenCalledWith("TextToSpeech");
    const android = lookup("android", true);
    expect(android.engine).toEqual({ platform: "android", tts: android.tts });
  });

  it("is nothing on the website, and in an app built before the plugin (it would answer 'not implemented')", () => {
    const website = lookup(null, true);
    expect(website.engine).toBeNull();
    expect(website.register).not.toHaveBeenCalled();
    const oldApp = lookup("android", false);
    expect(oldApp.engine).toBeNull();
    expect(oldApp.register).not.toHaveBeenCalled();
  });

  it("never throws", () => {
    const broken = () => {
      throw new Error("no bridge");
    };
    expect(findNativeSpeech({ platform: broken })).toBeNull();
    expect(findNativeSpeech({ platform: () => "ios", pluginAvailable: broken })).toBeNull();
    expect(findNativeSpeech({ platform: () => "ios", pluginAvailable: () => true, register: broken })).toBeNull();
    // The server render: no window, no app
    expect(findNativeSpeech()).toBeNull();
  });
});

/**
 * The real Capacitor runtime (@capacitor/core) with the bridge an app injects: `androidBridge` or
 * `webkit.messageHandlers.bridge`, the native plugins' headers, and nativePromise() for the calls, set on the runtime's
 * own object (window.Capacitor). The speech module is loaded afresh for each test; Capacitor itself is not (a package
 * of node_modules), and like in an app it keeps a plugin registered once: the builds without the plugin come first.
 */
const runtime = (globalThis as unknown as { Capacitor: Record<string, unknown> }).Capacitor;

function nativeBridge(platform: NativePlatform, plugins: string[], voices = ANDROID_NATIVE_VOICES) {
  const calls: Array<{ plugin: string; method: string; options: unknown }> = [];
  const methods = ["speak", "stop", "getSupportedVoices", "getSupportedLanguages", "isLanguageSupported", "openInstall"];
  runtime.PluginHeaders = plugins.map((name) => ({ name, methods: methods.map((method) => ({ name: method, rtype: "promise" })) }));
  runtime.nativePromise = async (plugin: string, method: string, options: unknown) => {
    calls.push({ plugin, method, options });
    if (plugin === TTS_PLUGIN && method === "getSupportedVoices") return { voices };
    return undefined;
  };
  if (platform === "android") vi.stubGlobal("androidBridge", { postMessage: () => undefined });
  else vi.stubGlobal("webkit", { messageHandlers: { bridge: { postMessage: () => undefined } } });
  return calls;
}

/** The Android System WebView: no speechSynthesis. */
function androidWebView() {
  vi.stubGlobal("window", { localStorage: createMemoryStorage() });
  vi.stubGlobal("document", { documentElement: { lang: "fr" } });
}

const loadSpeech = () => import("./speech");

describe("engine of each kind of page (real Capacitor runtime)", () => {
  beforeEach(() => {
    // A page registers the plugin once; a test loading the speech module again gets Capacitor's "already registered"
    // warning (and the same plugin)
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    delete runtime.PluginHeaders;
    delete runtime.nativePromise;
    vi.restoreAllMocks();
  });

  it("old Android app without the plugin: no engine at all, the announcer beeps instead", async () => {
    const calls = nativeBridge("android", ["App", "BackgroundGeolocation"]);
    androidWebView();
    const speech = await loadSpeech();
    expect(speech.speechEngine()).toBeNull();
    expect(speech.canSpeak()).toBe(false);
    expect(speech.speak("Go", "fr-FR")).toBe(false);
    const { createAnnouncer } = await import("@/features/running/service/announcer");
    const announcer = createAnnouncer();
    expect(announcer.available()).toBe(false);
    let tones = 0;
    class FakeAudioContext {
      state = "running";
      currentTime = 0;
      destination = {};
      createOscillator() {
        const param = { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined };
        return { type: "sine", frequency: param, connect: () => undefined, start: () => void tones++, stop: () => undefined };
      }
      createGain() {
        return { gain: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined }, connect: () => undefined };
      }
    }
    Object.assign(window, { AudioContext: FakeAudioContext });
    announcer.announce("Kilomètre 1", { voice: true, vibrate: false });
    expect(tones).toBe(1);
    expect(calls).toEqual([]);
  });

  it("old iOS app without the plugin: the WKWebView's speechSynthesis, as before", async () => {
    const calls = nativeBridge("ios", ["App"]);
    const { synthesis } = installFakeSpeech({ voices: IOS_VOICES });
    const speech = await loadSpeech();
    expect(speech.speechEngine()).toBe("web");
    speech.primeSpeech();
    speech.speak("Go", "fr-FR");
    expect(synthesis.spoken.map((utterance) => utterance.text)).toEqual([" ", "Go"]);
    expect(calls).toEqual([]);
  });

  it("website: the browser's engine, the plugin never called", async () => {
    const { synthesis } = installFakeSpeech({ voices: IOS_VOICES });
    const speech = await loadSpeech();
    expect(speech.speechEngine()).toBe("web");
    expect(speech.hasNativeSpeech()).toBe(false);
    speech.speak("Go", "fr-FR");
    expect(synthesis.calls).toEqual(["cancel", "speak:Go"]);
  });

  it("Android app with the plugin: the cues go to TextToSpeech through the bridge", async () => {
    const calls = nativeBridge("android", ["App", TTS_PLUGIN]);
    androidWebView();
    const speech = await loadSpeech();
    expect(speech.speechEngine()).toBe("android");
    expect(speech.rankedVoices("fr-FR")).toBeNull();
    await flushPromises();
    expect(speech.speak("Kilomètre 1", "fr-FR", { rate: 1 })).toBe(true);
    speech.cancelSpeech();
    await flushPromises();
    expect(calls.map(({ plugin, method }) => `${plugin}.${method}`)).toEqual([
      "TextToSpeech.getSupportedVoices",
      "TextToSpeech.speak",
      "TextToSpeech.stop",
    ]);
    expect(calls[1].options).toEqual({
      text: "Kilomètre 1",
      lang: "fr-FR",
      rate: 1,
      pitch: 1,
      volume: 1,
      voice: ANDROID_NATIVE_VOICES.findIndex((voice) => voice.voiceURI === "fr-FR-language"),
      queueStrategy: 0,
    });
  });

  it("iOS app with the plugin: AVSpeechSynthesizer, not the web view's speechSynthesis", async () => {
    const calls = nativeBridge("ios", [TTS_PLUGIN]);
    const { synthesis } = installFakeSpeech({ voices: IOS_VOICES });
    const speech = await loadSpeech();
    expect(speech.speechEngine()).toBe("ios");
    speech.primeSpeech();
    speech.speak("Allez", "fr-FR");
    await flushPromises();
    expect(calls.map(({ method }) => method)).toEqual(["getSupportedVoices", "speak"]);
    expect(synthesis.calls).toEqual([]);
  });
});
