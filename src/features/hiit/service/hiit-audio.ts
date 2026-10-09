/**
 * Beeps, voice and vibration of a HIIT session.
 *
 * - Beeps use their own AudioContext (created through src/shared/lib/audio-feedback.ts) and are SCHEDULED on the audio
 *   clock ahead of time: `ctx.currentTime + (boundaryWall − now) / 1000`. The audio thread plays them on time even when
 *   the main thread is janky or throttled (a hidden page on Android keeps its running AudioContext). Each beep has a key
 *   (the cue it belongs to): a key is never scheduled or played twice, so the ahead-of-time schedule and the tick that
 *   crosses the same cue can never double a beep.
 * - `cancelScheduled()` (pause, seek, finish) stops and disconnects the oscillators that have not started yet; the ones
 *   already started stay recorded, so the tick does not play them again.
 * - A context created or resumed inside the tap only turns "running" a moment later (WebKit, Firefox): a beep asked for
 *   meanwhile (the first work tone of a session without prepare, the interval jumped to while paused) is kept and played
 *   as soon as the resume settles, if that is within CUE_GRACE_MS; otherwise, or with a context that stays blocked, it is
 *   dropped rather than played late.
 * - When the audio clock stops (iOS suspends or "interrupts" the context when the screen locks, a call comes in...) the
 *   pending beeps would play late: `outOfSync()` tells the controller to cancel and schedule again.
 * - The shared `ensureAudioContext` only resumes a "suspended" context; WebKit also has an "interrupted" state, so the
 *   resume logic is here (the shared file is used by other features and left unchanged).
 * - unlock() must run synchronously inside the user's tap (Start, Resume, "turn sound back on"): browsers only let a page
 *   produce sound after a gesture, and iOS only speaks after a first utterance made inside one.
 * - Voice goes through the running module's announcer (7 locales, <html lang>; the voice chosen on this device, else the
 *   best installed one, at a natural rate: src/shared/lib/speech). Nothing here can
 *   guarantee sound with the screen locked: cues are a comfort, the timer itself is computed from timestamps.
 * Every browser call is wrapped in try/catch: a missing or broken audio stack never breaks the timer.
 */
import { CUE_GRACE_MS } from "../model/cues";

import type { Announcer } from "@/features/running/service/announcer";

import { getAudioContext, vibrate as vibrateDevice } from "@/shared/lib/audio-feedback";
import { createAnnouncer } from "@/features/running/service/announcer";

export type HiitTone = "pip" | "work" | "rest" | "finish";

/**
 * - idle: no context yet (it is only created inside a tap);
 * - running: beeps can play;
 * - blocked: a context exists but the browser keeps it suspended or interrupted (a tap on "turn sound back on" fixes it);
 * - unavailable: no Web Audio in this browser.
 */
export type HiitAudioState = "idle" | "running" | "blocked" | "unavailable";

// Structural types of the few Web Audio members used, so tests can pass a fake context
interface AudioParamLike {
  setValueAtTime(value: number, time: number): unknown;
  exponentialRampToValueAtTime(value: number, time: number): unknown;
}
interface AudioNodeLike {
  connect(destination: any): unknown;
  disconnect?(): void;
}
export interface OscillatorLike extends AudioNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}
export interface GainLike extends AudioNodeLike {
  gain: AudioParamLike;
}
interface BufferSourceLike extends AudioNodeLike {
  buffer: any;
  start(when?: number): void;
}
export interface AudioContextLike {
  readonly state: string;
  readonly currentTime: number;
  readonly destination: any;
  resume(): Promise<void>;
  createOscillator(): OscillatorLike;
  createGain(): GainLike;
  createBuffer?(channels: number, length: number, sampleRate: number): any;
  createBufferSource?(): BufferSourceLike;
  addEventListener?(type: "statechange", listener: () => void): void;
}

export interface HiitAudio {
  /** Inside the user's tap, synchronously: creates or resumes the audio context and primes speech (iOS). */
  unlock(): void;
  /** Outside a gesture (page visible again): resumes a suspended or interrupted context when the browser allows it. */
  resume(): void;
  state(): HiitAudioState;
  subscribe(listener: (state: HiitAudioState) => void): () => void;
  /**
   * Schedules `tone` at wall time `atWallMs` on the audio clock. True when the key is scheduled (now or before); false
   * when it could not be (no running context, or less than MIN_LEAD_MS ahead: the tick plays it when it comes).
   */
  schedule(key: string, tone: HiitTone, atWallMs: number, nowWallMs: number): boolean;
  /** Plays now, unless this key was already scheduled or played. True when a tone was started. */
  play(key: string, tone: HiitTone): boolean;
  has(key: string): boolean;
  /** Stops the beeps not started yet (pause, seek, finish); started ones stay recorded as played. */
  cancelScheduled(): void;
  /** cancelScheduled() and forget every key (a seek: the same cues may legitimately sound again). */
  reset(): void;
  /** True when pending beeps no longer match the wall clock (audio clock stopped or drifted): cancel and schedule again. */
  outOfSync(nowWallMs: number): boolean;
  /** Speech synthesis with a voice for the page language (or not known yet). */
  canSpeak(): boolean;
  /**
   * Speaks the text in the page language (a new text replaces one still being spoken). fallbackBeep: the announcer's
   * beep when the engine fails to say it (false by default: the session's own tone already marks the cue).
   */
  speak(text: string, options?: { fallbackBeep?: boolean }): void;
  cancelSpeech(): void;
  /** Android only (no Vibration API on iOS); ignored by the browser while the page is hidden. */
  vibrate(pattern: number | number[]): void;
}

export interface HiitAudioDeps {
  createContext?: () => AudioContextLike | null;
  announcer?: Announcer;
  vibrate?: (pattern: number | number[]) => void;
  /** Monotonic ms, for the age of a beep waiting for the context to resume (performance.now() by default). */
  now?: () => number;
}

const monotonicNow = () => (typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now());

/** A beep scheduled closer than this is left to the tick (a start time already in the past would play at once, late). */
export const MIN_LEAD_MS = 50;
/** Drift between the audio and wall clocks above which pending beeps are scheduled again. */
const SYNC_TOLERANCE_S = 0.08;
/** Played beeps are remembered this long (the tick may cross their cue a little later), then forgotten. */
const KEEP_PLAYED_S = 30;
const VOLUME_FLOOR = 0.0001;
const ATTACK_S = 0.01;

interface Note {
  hz: number;
  offsetS: number;
  durationS: number;
}

/** Distinct sounds: short pips for 3-2-1, a long high tone for work, a falling pair for rest, a rising arpeggio at the end. */
const TONES: Record<HiitTone, { notes: Note[]; volume: number }> = {
  pip: { notes: [{ hz: 880, offsetS: 0, durationS: 0.12 }], volume: 0.25 },
  work: { notes: [{ hz: 1320, offsetS: 0, durationS: 0.5 }], volume: 0.3 },
  rest: {
    notes: [
      { hz: 784, offsetS: 0, durationS: 0.2 },
      { hz: 587, offsetS: 0.22, durationS: 0.3 },
    ],
    volume: 0.3,
  },
  finish: {
    notes: [
      { hz: 880, offsetS: 0, durationS: 0.16 },
      { hz: 1109, offsetS: 0.18, durationS: 0.16 },
      { hz: 1319, offsetS: 0.36, durationS: 0.6 },
    ],
    volume: 0.3,
  },
};

const toneLength = (tone: HiitTone) => Math.max(...TONES[tone].notes.map((note) => note.offsetS + note.durationS));

interface Voice {
  oscillator: OscillatorLike;
  gain: GainLike;
}

interface Entry {
  voices: Voice[];
  /** Audio time of the first note. */
  startS: number;
  endS: number;
}

function defaultContext(): AudioContextLike | null {
  return getAudioContext() as unknown as AudioContextLike | null;
}

export function createHiitAudio(deps: HiitAudioDeps = {}): HiitAudio {
  const createContext = deps.createContext ?? defaultContext;
  const announcer = deps.announcer ?? createAnnouncer();
  const vibrateFn = deps.vibrate ?? vibrateDevice;
  const now = deps.now ?? monotonicNow;

  let context: AudioContextLike | null = null;
  let unavailable = false;
  /** resume() calls not settled yet: the context may turn "running" in a moment. */
  let resuming = 0;
  /** The latest beep asked for while the context was resuming: played when it settles "running", if still fresh. */
  let pendingPlay: { key: string; tone: HiitTone; at: number } | null = null;
  const entries = new Map<string, Entry>();
  /** currentTime − wall seconds when the pending beeps were scheduled (null: nothing pending). */
  let anchor: number | null = null;
  const listeners = new Set<(state: HiitAudioState) => void>();
  let lastState: HiitAudioState = "idle";

  const state = (): HiitAudioState => {
    if (!context) return unavailable ? "unavailable" : "idle";
    try {
      if (context.state === "running") return "running";
      if (context.state === "closed") return "idle";
    } catch {
      return "unavailable";
    }
    return "blocked";
  };

  const notify = () => {
    const next = state();
    if (next === lastState) return;
    lastState = next;
    for (const listener of [...listeners]) {
      try {
        listener(next);
      } catch {
        // a listener never breaks the audio service
      }
    }
  };

  const runningContext = (): AudioContextLike | null => {
    try {
      return context && context.state === "running" ? context : null;
    } catch {
      return null;
    }
  };

  const tryResume = (target: AudioContextLike) => {
    try {
      // "interrupted" is WebKit's state after a call, Siri or a locked screen: resume() applies to it too
      if (target.state === "suspended" || target.state === "interrupted") {
        resuming++;
        const settled = () => {
          resuming = Math.max(0, resuming - 1);
          notify();
          playPending();
        };
        void Promise.resolve(target.resume()).then(settled, settled);
      }
    } catch {
      // the browser refused: state() stays "blocked" and the UI offers a tap
    }
  };

  const hasPending = (current: AudioContextLike) => {
    for (const entry of entries.values()) if (entry.startS > current.currentTime) return true;
    return false;
  };

  const stopVoices = (entry: Entry) => {
    for (const voice of entry.voices) {
      try {
        voice.oscillator.stop(0);
      } catch {
        // already stopped (some WebKit versions throw on a second stop)
      }
      try {
        // Disconnected, a node can no longer be heard whatever its start and stop times
        voice.gain.disconnect?.();
      } catch {
        // ignore
      }
    }
  };

  const prune = (current: AudioContextLike) => {
    for (const [key, entry] of entries) {
      if (entry.endS < current.currentTime - KEEP_PLAYED_S) entries.delete(key);
    }
  };

  const synth = (current: AudioContextLike, tone: HiitTone, startS: number): Voice[] | null => {
    const { notes, volume } = TONES[tone];
    const voices: Voice[] = [];
    try {
      for (const note of notes) {
        const at = startS + note.offsetS;
        const oscillator = current.createOscillator();
        const gain = current.createGain();
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(note.hz, at);
        // Short attack and exponential release: no click at the start or the end of the tone
        gain.gain.setValueAtTime(VOLUME_FLOOR, at);
        gain.gain.exponentialRampToValueAtTime(volume, at + ATTACK_S);
        gain.gain.exponentialRampToValueAtTime(VOLUME_FLOOR, at + note.durationS);
        oscillator.connect(gain);
        gain.connect(current.destination);
        voices.push({ oscillator, gain });
        oscillator.start(at);
        oscillator.stop(at + note.durationS + 0.02);
      }
      return voices;
    } catch {
      // A half-built tone is silenced rather than left playing without an entry to cancel it
      stopVoices({ voices, startS, endS: startS });
      return null;
    }
  };

  /** Starts `tone` now under `key` (never twice for a key). */
  const playNow = (current: AudioContextLike, key: string, tone: HiitTone): boolean => {
    if (entries.has(key)) return false;
    try {
      prune(current);
      // Started at currentTime: never "pending", so a cancel right after (a manual finish) does not cut it
      const startS = current.currentTime;
      const voices = synth(current, tone, startS);
      if (!voices) return false;
      entries.set(key, { voices, startS, endS: startS + toneLength(tone) });
      return true;
    } catch {
      return false;
    }
  };

  /** After a resume settled: the beep asked for meanwhile, when the context runs and the cue is still fresh. */
  function playPending() {
    const pending = pendingPlay;
    if (!pending) return;
    const current = runningContext();
    // Another resume may still bring the context up: the beep waits for it
    if (!current && resuming > 0) return;
    pendingPlay = null;
    if (current && now() - pending.at <= CUE_GRACE_MS) playNow(current, pending.key, pending.tone);
  }

  const cancelScheduled = () => {
    const current = context;
    for (const [key, entry] of entries) {
      let pending = true;
      try {
        pending = !current || entry.startS > current.currentTime;
      } catch {
        pending = true;
      }
      if (!pending) continue;
      stopVoices(entry);
      entries.delete(key);
    }
    anchor = null;
    // Pause, seek or finish: a beep waiting for the resume belongs to the old timeline
    pendingPlay = null;
  };

  const speaks = () => {
    try {
      return announcer.available();
    } catch {
      return false;
    }
  };

  return {
    unlock() {
      try {
        if (!context || context.state === "closed") {
          // A closed context's nodes are dead: nothing scheduled on it can still play
          entries.clear();
          anchor = null;
          context = createContext();
          unavailable = context === null;
          context?.addEventListener?.("statechange", notify);
        }
        if (context) {
          tryResume(context);
          if (context.createBuffer && context.createBufferSource) {
            // Older iOS only opens the audio output after a sound started inside the gesture: one silent sample
            const source = context.createBufferSource();
            source.buffer = context.createBuffer(1, 1, 22050);
            source.connect(context.destination);
            source.start(0);
          }
        }
      } catch {
        // No audio output: vibration and the visual timer remain
      }
      try {
        announcer.unlock();
      } catch {
        // ignore: no speech
      }
      notify();
    },

    resume() {
      if (context) tryResume(context);
      notify();
    },

    state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    schedule(key, tone, atWallMs, nowWallMs) {
      const current = runningContext();
      if (!current) return false;
      if (entries.has(key)) return true;
      if (!Number.isFinite(atWallMs) || !Number.isFinite(nowWallMs)) return false;
      const leadMs = atWallMs - nowWallMs;
      if (leadMs < MIN_LEAD_MS) return false;
      try {
        prune(current);
        const offset = current.currentTime - nowWallMs / 1000;
        if (anchor === null || !hasPending(current)) anchor = offset;
        const startS = current.currentTime + leadMs / 1000;
        const voices = synth(current, tone, startS);
        if (!voices) return false;
        entries.set(key, { voices, startS, endS: startS + toneLength(tone) });
        return true;
      } catch {
        return false;
      }
    },

    play(key, tone) {
      const current = runningContext();
      if (current) return playNow(current, key, tone);
      // Created or resumed inside the tap, not running yet: played once the resume settles (the latest beep wins)
      if (context && resuming > 0 && !entries.has(key)) pendingPlay = { key, tone, at: now() };
      return false;
    },

    has: (key) => entries.has(key),

    cancelScheduled,

    reset() {
      cancelScheduled();
      entries.clear();
    },

    outOfSync(nowWallMs) {
      const current = context;
      if (!current || !Number.isFinite(nowWallMs)) return false;
      try {
        if (!hasPending(current)) return false;
        // A stopped audio clock (suspended, interrupted) would play every pending beep late, in a burst, once resumed
        if (current.state !== "running") return true;
        if (anchor === null) return false;
        return Math.abs(current.currentTime - nowWallMs / 1000 - anchor) > SYNC_TOLERANCE_S;
      } catch {
        return true;
      }
    },

    canSpeak: speaks,

    speak(text, options) {
      if (!text || !speaks()) return;
      try {
        // Checked above; the engine can still fail later (the app's engine without voice data for the language, a
        // network voice offline): the announcer's beep then only when asked, never on top of the session's own tone
        announcer.announce(text, { voice: true, vibrate: false, fallbackBeep: options?.fallbackBeep === true });
      } catch {
        // ignore: best effort
      }
    },

    cancelSpeech() {
      try {
        announcer.cancel();
      } catch {
        // ignore
      }
    },

    vibrate(pattern) {
      try {
        vibrateFn(pattern);
      } catch {
        // Vibration API missing or refused (no user tap yet, hidden page)
      }
    },
  };
}
