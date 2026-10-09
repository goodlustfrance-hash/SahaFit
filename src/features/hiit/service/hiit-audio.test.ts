import { afterEach, describe, expect, it, vi } from "vitest";

import { T0, createFakeAnnouncer, createFakeAudioContext, createFakeClock, flushMicrotasks } from "./test-utils/fakes";
import { MIN_LEAD_MS, createHiitAudio } from "./hiit-audio";

import type { FakeAudioContext } from "./test-utils/fakes";

import { ANDROID_NATIVE_VOICES } from "@/shared/lib/speech/test-utils/native-voice-lists";
import { createFakeTts } from "@/shared/lib/speech/test-utils/fake-tts";
import { createMemoryStorage } from "@/shared/lib/speech/test-utils/fake-speech";
import { setNativeSpeechEngine } from "@/shared/lib/speech/speech";
import { createAnnouncer } from "@/features/running/service/announcer";

function setup(options: { state?: string; noAudio?: boolean } = {}) {
  const clock = createFakeClock();
  const announcer = createFakeAnnouncer();
  const vibrations: Array<number | number[]> = [];
  let context: FakeAudioContext | null = null;
  let created = 0;
  const audio = createHiitAudio({
    createContext: () => {
      created++;
      if (options.noAudio) return null;
      context = createFakeAudioContext(clock, { state: options.state });
      return context;
    },
    announcer,
    vibrate: (pattern) => {
      vibrations.push(pattern);
    },
  });
  return { clock, announcer, vibrations, audio, context: () => context as FakeAudioContext, created: () => created };
}

const at = (seconds: number) => T0 + seconds * 1000;

describe("unlock", () => {
  it("creates the context only inside unlock, once, and primes speech", () => {
    const env = setup();
    expect(env.audio.state()).toBe("idle");
    expect(env.created()).toBe(0);
    env.audio.unlock();
    env.audio.unlock();
    expect(env.created()).toBe(1);
    expect(env.announcer.unlocks).toBe(2);
    expect(env.audio.state()).toBe("running");
  });

  it("reports unavailable without Web Audio, and nothing throws", () => {
    const env = setup({ noAudio: true });
    env.audio.unlock();
    expect(env.audio.state()).toBe("unavailable");
    expect(env.audio.schedule("a", "pip", at(5), at(0))).toBe(false);
    expect(env.audio.play("a", "pip")).toBe(false);
    expect(env.audio.outOfSync(at(0))).toBe(false);
    expect(() => env.audio.cancelScheduled()).not.toThrow();
  });

  it("resumes a context WebKit left interrupted, which ensureAudioContext does not", async () => {
    const env = setup();
    env.audio.unlock();
    const states: string[] = [];
    env.audio.subscribe((state) => states.push(state));
    env.context().suspend("interrupted");
    expect(env.audio.state()).toBe("blocked");
    env.audio.resume();
    expect(env.context().resumeCalls).toBe(1);
    await flushMicrotasks();
    expect(env.audio.state()).toBe("running");
    expect(states).toEqual(["blocked", "running"]);
  });

  it("resumes a suspended context inside the tap", async () => {
    const env = setup({ state: "suspended" });
    env.audio.unlock();
    expect(env.context().resumeCalls).toBe(1);
    expect(env.audio.state()).toBe("blocked");
    await flushMicrotasks();
    expect(env.audio.state()).toBe("running");
  });
});

describe("scheduled beeps", () => {
  it("schedules a key once, on the audio clock", () => {
    const env = setup();
    env.audio.unlock();
    env.clock.advance(2000);
    expect(env.audio.schedule("cue-1", "work", at(10), at(2))).toBe(true);
    expect(env.audio.schedule("cue-1", "work", at(10), at(2))).toBe(true);
    const oscillators = env.context().audible();
    expect(oscillators).toHaveLength(1);
    expect(oscillators[0].startAt).toBeCloseTo(10, 6);
    expect(oscillators[0].hz).toBe(1320);
    // The tick crossing the same cue does not play it again
    expect(env.audio.play("cue-1", "work")).toBe(false);
    expect(env.context().oscillators).toHaveLength(1);
  });

  it("leaves a beep too close or in the past to the tick, and refuses without a running context", () => {
    const env = setup();
    expect(env.audio.schedule("early", "pip", at(10), at(0))).toBe(false);
    env.audio.unlock();
    expect(env.audio.schedule("late", "pip", at(0) - 10, at(0))).toBe(false);
    expect(env.audio.schedule("close", "pip", at(0) + MIN_LEAD_MS - 1, at(0))).toBe(false);
    expect(env.audio.has("close")).toBe(false);
    expect(env.audio.play("close", "pip")).toBe(true);
    expect(env.context().audible()[0].startAt).toBe(0);
    env.context().suspend();
    expect(env.audio.schedule("suspended", "pip", at(5), at(0))).toBe(false);
    expect(env.audio.play("suspended", "pip")).toBe(false);
  });

  it("cancels only the beeps not started yet; started ones stay played", () => {
    const env = setup();
    env.audio.unlock();
    env.audio.schedule("first", "pip", at(1), at(0));
    env.audio.schedule("second", "rest", at(5), at(0));
    env.clock.advance(2000);
    env.audio.cancelScheduled();
    const [first, ...rest] = env.context().oscillators;
    expect(first.output?.connected).toBe(true);
    expect(rest.length).toBe(2);
    expect(rest.every((oscillator) => oscillator.output?.connected === false && oscillator.stoppedAt === 0)).toBe(true);
    expect(env.audio.has("first")).toBe(true);
    expect(env.audio.has("second")).toBe(false);
    expect(env.audio.play("first", "pip")).toBe(false);
  });

  it("forgets every key on reset (a seek back lives the same cues again)", () => {
    const env = setup();
    env.audio.unlock();
    env.audio.play("cue", "pip");
    env.audio.reset();
    expect(env.audio.has("cue")).toBe(false);
    expect(env.audio.play("cue", "pip")).toBe(true);
  });

  it("detects a stopped or drifting audio clock while beeps are pending", () => {
    const env = setup();
    env.audio.unlock();
    expect(env.audio.outOfSync(at(0))).toBe(false);
    env.audio.schedule("cue", "pip", at(30), at(0));
    env.clock.advance(1000);
    expect(env.audio.outOfSync(at(1))).toBe(false);
    // The wall clock jumped 200 ms ahead of the audio clock
    expect(env.audio.outOfSync(at(1.2))).toBe(true);
    env.context().suspend("interrupted");
    expect(env.audio.outOfSync(at(1))).toBe(true);
    env.audio.cancelScheduled();
    expect(env.audio.outOfSync(at(1))).toBe(false);
  });

  it("plays distinct tones: pips, work, rest and the finish arpeggio", () => {
    const env = setup();
    env.audio.unlock();
    env.audio.play("a", "pip");
    env.audio.play("b", "work");
    env.audio.play("c", "rest");
    env.audio.play("d", "finish");
    expect(env.context().oscillators.map((oscillator) => oscillator.hz)).toEqual([880, 1320, 784, 587, 880, 1109, 1319]);
  });
});

describe("voice and vibration", () => {
  it("speaks only with a voice, without the announcer's own beep or vibration", () => {
    const env = setup();
    env.audio.speak("Burpees");
    expect(env.announcer.spoken).toEqual(["Burpees"]);
    expect(env.announcer.options).toEqual([{ voice: true, vibrate: false, fallbackBeep: false }]);
    // The session's beeps off: the announcer's beep may mark a cue the engine fails to say
    env.audio.speak("Repos", { fallbackBeep: true });
    expect(env.announcer.options[1]).toEqual({ voice: true, vibrate: false, fallbackBeep: true });
    env.announcer.voices = false;
    env.audio.speak("Squats");
    expect(env.announcer.spoken).toEqual(["Burpees", "Repos"]);
    expect(env.audio.canSpeak()).toBe(false);
    expect(env.vibrations).toEqual([]);
  });

  it("never throws when the Vibration API does", () => {
    const audio = createHiitAudio({
      createContext: () => null,
      announcer: createFakeAnnouncer(),
      vibrate: () => {
        throw new Error("blocked");
      },
    });
    expect(() => audio.vibrate([100])).not.toThrow();
  });
});

describe("voice through the app's own speech engine", () => {
  afterEach(() => {
    setNativeSpeechEngine(undefined);
    vi.unstubAllGlobals();
  });

  it("keeps the beeps on the audio clock when the engine fails, the announcer beeping for the lost cue only when asked", async () => {
    // The Android app: no speechSynthesis, the plugin speaks; the announcer's own beep has its own audio context
    let announcerBeeps = 0;
    class AnnouncerAudioContext {
      state = "running";
      currentTime = 0;
      destination = {};
      createOscillator() {
        const param = { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined };
        return { type: "sine", frequency: param, connect: () => undefined, start: () => void announcerBeeps++, stop: () => undefined };
      }
      createGain() {
        return { gain: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined }, connect: () => undefined };
      }
    }
    vi.stubGlobal("window", { localStorage: createMemoryStorage(), AudioContext: AnnouncerAudioContext });
    vi.stubGlobal("document", { documentElement: { lang: "fr" } });
    const tts = createFakeTts(ANDROID_NATIVE_VOICES);
    setNativeSpeechEngine({ platform: "android", tts });
    const clock = createFakeClock();
    let context: FakeAudioContext | null = null;
    const audio = createHiitAudio({
      createContext: () => (context = createFakeAudioContext(clock)),
      announcer: createAnnouncer(),
      vibrate: () => undefined,
    });
    audio.unlock();
    await flushMicrotasks();
    expect(audio.canSpeak()).toBe(true);
    expect(audio.schedule("work-1", "work", at(5), at(0))).toBe(true);

    // The session's own tone marks the cue: no second beep on top of it
    audio.speak("Burpees");
    expect(tts.cues.map((cue) => cue.options.text)).toEqual(["Burpees"]);
    tts.cues[0].reject("This language is not supported.");
    await flushMicrotasks();
    expect(announcerBeeps).toBe(0);
    // The session's beeps off: the lost cue still makes a sound
    audio.speak("Repos", { fallbackBeep: true });
    tts.cues[1].reject("Failed to read text.");
    await flushMicrotasks();
    expect(announcerBeeps).toBe(1);
    // The session's own tone is untouched: still at 5 s, in sync with the wall clock
    expect((context as FakeAudioContext | null)?.audible().map((oscillator) => oscillator.startAt)).toEqual([5]);
    expect(audio.outOfSync(at(0))).toBe(false);

    tts.speaking = "throw";
    expect(() => audio.speak("Squats")).not.toThrow();
    expect(announcerBeeps).toBe(1);
    expect(audio.play("pip-1", "pip")).toBe(true);
    expect(() => audio.cancelSpeech()).not.toThrow();
    expect(tts.calls.at(-1)).toBe("stop");
  });
});
