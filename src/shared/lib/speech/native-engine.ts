import { Capacitor, registerPlugin } from "@capacitor/core";

import type { TTSOptions, TextToSpeechPlugin } from "@capacitor-community/text-to-speech";
import type { NativePlatform } from "@/shared/lib/native/native-app";

import { nativePlatform } from "@/shared/lib/native/native-app";

/**
 * The speech engine of the store app: @capacitor-community/text-to-speech, i.e. Android's TextToSpeech (the Android
 * System WebView has no speechSynthesis at all) and iOS's AVSpeechSynthesizer (it has the downloaded Premium and
 * Enhanced voices the WKWebView may not expose).
 *
 * Only in an app build that has the plugin: the app opens the live site, so an app build made before the plugin was
 * added loads this code too, and keeps the web engine (iOS) or the beeps (Android). The plugin is reached with
 * registerPlugin("TextToSpeech"), exactly what the package's entry does, without importing that entry: it reads
 * `window` as soon as it loads (it would break the server render) and brings a Web Speech fallback the site does not
 * use. Only its types are imported.
 */

export const TTS_PLUGIN = "TextToSpeech";

/** The plugin calls the speech module makes. */
export type NativeTts = Pick<TextToSpeechPlugin, "speak" | "stop" | "getSupportedVoices">;

export interface NativeSpeechEngine {
  platform: NativePlatform;
  tts: NativeTts;
}

/** What the lookup asks (the app and Capacitor by default, a test's answers otherwise). */
export interface NativeSpeechLookup {
  /** The store app's platform, null outside it (the website, the server render). */
  platform?: () => NativePlatform | null;
  /** The app build has the plugin's native side (Capacitor.isPluginAvailable). */
  pluginAvailable?: (name: string) => boolean;
  register?: () => NativeTts;
}

/** QueueStrategy.Flush: a new cue stops the one being spoken instead of waiting behind it. */
export const QUEUE_FLUSH: NonNullable<TTSOptions["queueStrategy"]> = 0;

const registerTts = (): NativeTts => registerPlugin<TextToSpeechPlugin>(TTS_PLUGIN);
const capacitorHasPlugin = (name: string) => Capacitor.isPluginAvailable(name);

/** The app's native engine, or null: the website, the server render, or an app build without the plugin. Never throws. */
export function findNativeSpeech({
  platform = nativePlatform,
  pluginAvailable = capacitorHasPlugin,
  register = registerTts,
}: NativeSpeechLookup = {}): NativeSpeechEngine | null {
  try {
    const app = platform();
    if (app === null || !pluginAvailable(TTS_PLUGIN)) return null;
    return { platform: app, tts: register() };
  } catch {
    return null;
  }
}
