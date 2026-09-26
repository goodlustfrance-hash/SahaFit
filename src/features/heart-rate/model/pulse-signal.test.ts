import { describe, expect, it } from "vitest";

import { bpmFromTaps, TAP_PULSE } from "./tap-pulse";
import { estimateHeartRate, isFingerOnLens, movingAverage, resample } from "./pulse-signal";
import { agreedBpm, createPulseMeasurement, EFFORT_MEASUREMENT, PULSE_MEASUREMENT } from "./pulse-measurement";

import type { PulseSample } from "./pulse-signal";

/** Deterministic noise (mulberry32). */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Frames of a fingertip on a lit lens: a red around 200 that dips at each beat (with the notch of a real pulse wave),
 * a slow drift, camera noise, frames at about 30 fps with jitter and a few dropped.
 */
function fingerFrames(options: { bpm: number; seconds: number; noise?: number; seed?: number; start?: number }) {
  const { bpm, seconds, noise = 0.3, seed = 1, start = 0 } = options;
  const next = random(seed);
  const samples: PulseSample[] = [];
  for (let t = start; t < start + seconds * 1000; t += 33.3 + (next() - 0.5) * 8) {
    if (next() < 0.03) continue;
    const phase = (2 * Math.PI * bpm * t) / 60000;
    const pulse = Math.cos(phase) + 0.35 * Math.cos(2 * phase + 0.8);
    const drift = 6 * Math.sin((2 * Math.PI * t) / 9000) + t / 4000;
    const red = 200 - 1.2 * pulse + drift + (next() - 0.5) * 2 * noise;
    samples.push({ t, red, green: 40, blue: 30 });
  }
  return samples;
}

describe("finger on the lens", () => {
  it("is seen from a red image, not from an ordinary scene or darkness", () => {
    expect(isFingerOnLens({ red: 210, green: 45, blue: 30 })).toBe(true);
    expect(isFingerOnLens({ red: 90, green: 22, blue: 18 })).toBe(true);
    expect(isFingerOnLens({ red: 120, green: 115, blue: 100 })).toBe(false);
    expect(isFingerOnLens({ red: 12, green: 3, blue: 2 })).toBe(false);
  });
});

describe("signal helpers", () => {
  it("resamples frames at a fixed rate and averages around each value", () => {
    const samples = [0, 100, 200].map((t) => ({ t, red: t / 10, green: 0, blue: 0 }));
    expect(resample(samples, 20)).toEqual([0, 5, 10, 15, 20]);
    expect(movingAverage([1, 2, 3, 4, 5], 3)).toEqual([1.5, 2, 3, 4, 4.5]);
  });
});

describe("heart rate from the red of the frames", () => {
  it.each([48, 60, 72, 95, 120, 160])("finds %i bpm within 2 bpm", (bpm) => {
    const estimate = estimateHeartRate(fingerFrames({ bpm, seconds: 10, seed: bpm }));
    expect(estimate).not.toBeNull();
    expect(Math.abs(estimate!.bpm - bpm)).toBeLessThanOrEqual(2);
    expect(estimate!.confidence).toBeGreaterThan(0.6);
  });

  it("gives a low confidence, or nothing, for noise without a pulse", () => {
    const next = random(7);
    const samples = Array.from({ length: 300 }, (_, index) => ({ t: index * 33.3, red: 200 + (next() - 0.5) * 4, green: 40, blue: 30 }));
    const estimate = estimateHeartRate(samples);
    expect(estimate === null || estimate.confidence < PULSE_MEASUREMENT.minConfidence).toBe(true);
  });

  it("needs 4 seconds of signal, and a signal that moves", () => {
    expect(estimateHeartRate(fingerFrames({ bpm: 70, seconds: 3 }))).toBeNull();
    const flat = Array.from({ length: 300 }, (_, index) => ({ t: index * 33.3, red: 255, green: 60, blue: 50 }));
    expect(estimateHeartRate(flat)).toBeNull();
  });
});

describe("a measurement with the camera", () => {
  /** Feeds the frames one by one, as the camera does; returns every progress. */
  function run(samples: PulseSample[], config = PULSE_MEASUREMENT) {
    const measurement = createPulseMeasurement(config);
    const seen: PulseSample[] = [];
    return samples.map((sample) => {
      seen.push(sample);
      return measurement.update(seen);
    });
  }

  it("waits for the finger, settles, measures 20 seconds and gives the pulse", () => {
    const uncovered = Array.from({ length: 30 }, (_, index) => ({ t: index * 33, red: 120, green: 118, blue: 110 }));
    const progress = run([...uncovered, ...fingerFrames({ bpm: 68, seconds: 25, start: 1000, seed: 3 })]);
    expect(progress[0].phase).toBe("no_finger");
    expect(progress[40].phase).toBe("settling");
    expect(progress.some((step) => step.phase === "measuring" && step.liveBpm !== null)).toBe(true);
    const last = progress[progress.length - 1];
    expect(last.phase).toBe("done");
    expect(Math.abs(last.bpm! - 68)).toBeLessThanOrEqual(2);
  });

  it("keeps going through a short slip of the finger, and starts again when it is lifted", () => {
    const frames = fingerFrames({ bpm: 75, seconds: 12, seed: 5 });
    const slip = frames.map((sample) => (sample.t > 6000 && sample.t < 6300 ? { ...sample, red: 100, green: 100, blue: 100 } : sample));
    const kept = run(slip);
    expect(kept[kept.length - 1].phase).toBe("measuring");
    expect(kept[kept.length - 1].progress).toBeGreaterThan(0.45);

    const lifted = frames.map((sample) => (sample.t > 6000 && sample.t < 7500 ? { ...sample, red: 100, green: 100, blue: 100 } : sample));
    const restarted = run(lifted);
    expect(restarted.some((step) => step.phase === "no_finger" && step !== restarted[0])).toBe(true);
    expect(restarted[restarted.length - 1].progress).toBeLessThan(0.2);
  });

  it("measures longer rather than failing when the start was shaky", () => {
    const next = random(21);
    const shaky = Array.from({ length: 300 }, (_, index) => ({ t: index * 33.3, red: 200 + (next() - 0.5) * 30, green: 40, blue: 30 }));
    const steady = fingerFrames({ bpm: 82, seconds: 26, start: 10000, seed: 9 });
    const progress = run([...shaky, ...steady]);
    const last = progress[progress.length - 1];
    expect(last.phase).toBe("done");
    expect(Math.abs(last.bpm! - 82)).toBeLessThanOrEqual(2);
  });

  it("measures an effort in about 12 seconds", () => {
    const progress = run(fingerFrames({ bpm: 142, seconds: 13, seed: 4 }), EFFORT_MEASUREMENT);
    const doneAt = progress.findIndex((step) => step.phase === "done");
    expect(doneAt).toBeGreaterThan(0);
    expect(Math.abs(progress[doneAt].bpm! - 142)).toBeLessThanOrEqual(2);
  });

  it("keeps the estimates that agree, and none when they are scattered", () => {
    expect(agreedBpm([70, 71, 69, 72, 70, 70, 110, 71])).toBe(70);
    expect(agreedBpm([60, 90, 75, 120, 55, 100, 80, 65])).toBeNull();
    expect(agreedBpm([70, 70, 70])).toBeNull();
  });

  it("fails rather than guesses when the signal has no clear pulse", () => {
    const next = random(11);
    const noisy = Array.from({ length: 1200 }, (_, index) => ({ t: index * 33.3, red: 200 + (next() - 0.5) * 6, green: 40, blue: 30 }));
    const progress = run(noisy);
    expect(progress[progress.length - 1]).toMatchObject({ phase: "failed", bpm: null });
  });
});

describe("pulse tapped by hand", () => {
  const taps = (intervals: number[]) =>
    intervals.reduce<number[]>((times, interval) => [...times, times[times.length - 1] + interval], [0]);

  it("reads the rate from the median time between taps", () => {
    expect(bpmFromTaps(taps(Array(TAP_PULSE.taps - 1).fill(800)))).toEqual({ ok: true, bpm: 75 });
    expect(bpmFromTaps(taps([850, 800, 790, 820, 760, 800, 810, 1200, 800, 790, 805]))).toEqual({ ok: true, bpm: 75 });
  });

  it("asks for all the taps and refuses irregular ones", () => {
    expect(bpmFromTaps(taps([800, 800, 800]))).toEqual({ ok: false, reason: "too_few" });
    expect(bpmFromTaps(taps([400, 1200, 500, 1100, 800, 400, 1300, 600, 900, 450, 1250]))).toEqual({ ok: false, reason: "irregular" });
  });
});
