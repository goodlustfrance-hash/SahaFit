import { vi } from "vitest";

import type { VoiceLike } from "../voice-ranking";
import type { VoiceStorage } from "../voice-preference";

/** A SpeechSynthesisUtterance stand-in that keeps what was set on it. */
export class FakeUtterance {
  lang = "";
  voice: VoiceLike | null = null;
  rate = 1;
  pitch = 1;
  volume = 1;
  /** Set by speak(); a test calls it as the engine would ({ error: "network" }, { error: "interrupted" }…). */
  onerror: ((event: { error: string }) => void) | null = null;

  constructor(public text: string) {}
}

export interface FakeSynthesis {
  voices: VoiceLike[];
  /** Every call in order: "cancel", "resume", "speak:<text>". */
  calls: string[];
  spoken: FakeUtterance[];
  paused: boolean;
  getVoices(): VoiceLike[];
  speak(utterance: FakeUtterance): void;
  cancel(): void;
  resume(): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
  /** Late voice loading (Chrome, Android): replaces the list and sends "voiceschanged". */
  loadVoices(voices: VoiceLike[]): void;
  listenerCount(): number;
}

export function createFakeSynthesis(voices: VoiceLike[] = []): FakeSynthesis {
  const listeners = new Set<() => void>();
  const synthesis: FakeSynthesis = {
    voices,
    calls: [],
    spoken: [],
    paused: false,
    getVoices: () => synthesis.voices,
    speak(utterance) {
      synthesis.calls.push(`speak:${utterance.text}`);
      synthesis.spoken.push(utterance);
    },
    cancel() {
      synthesis.calls.push("cancel");
    },
    resume() {
      synthesis.calls.push("resume");
      synthesis.paused = false;
    },
    addEventListener(type, listener) {
      if (type === "voiceschanged") listeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === "voiceschanged") listeners.delete(listener);
    },
    loadVoices(next) {
      synthesis.voices = next;
      for (const listener of [...listeners]) listener();
    },
    listenerCount: () => listeners.size,
  };
  return synthesis;
}

export function createMemoryStorage(initial: Record<string, string> = {}): VoiceStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

/** A storage that refuses everything, like Safari's private mode of old or a blocked site. */
export function createBrokenStorage(): VoiceStorage {
  const refuse = () => {
    throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
  };
  return { getItem: refuse, setItem: refuse, removeItem: refuse };
}

/**
 * Installs a browser with speech synthesis on the globals the speech module reads (window.speechSynthesis,
 * SpeechSynthesisUtterance, window.localStorage, <html lang>, and navigator.onLine when `offline` is given). Undo with
 * vi.unstubAllGlobals().
 */
export function installFakeSpeech(options: { voices?: VoiceLike[]; storage?: VoiceStorage | null; lang?: string; offline?: boolean } = {}) {
  const synthesis = createFakeSynthesis(options.voices ?? []);
  const storage = options.storage === undefined ? createMemoryStorage() : options.storage;
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  vi.stubGlobal("window", { speechSynthesis: synthesis, localStorage: storage });
  vi.stubGlobal("document", { documentElement: { lang: options.lang ?? "fr" } });
  if (options.offline !== undefined) vi.stubGlobal("navigator", { onLine: !options.offline });
  return { synthesis, storage };
}
