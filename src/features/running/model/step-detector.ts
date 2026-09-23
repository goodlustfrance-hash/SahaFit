/**
 * Step detection from the phone accelerometer (DeviceMotion "accelerationIncludingGravity"), pure and synchronous.
 *
 * "Pas estimés par les mouvements du téléphone": this is an ESTIMATE. It is used only when the device has no native
 * step counter, and its precision (target ±5 % on regular walking and running) must be validated on real devices and
 * carrying positions before it is presented as anything more than an estimate.
 *
 * Pipeline, every filter written with the real time between samples (browsers deliver 20 to 100 Hz, irregularly):
 * 1. Gravity: low-pass of the raw vector (time constant ~1 s), whatever the orientation of the phone.
 * 2. Vertical acceleration, orientation independent: |raw| - |gravity|. To first order this is the dynamic
 *    acceleration projected on the gravity direction (|g + d| = |g| + d.g/|g| + O(d²)), but unlike an explicit
 *    projection on the low-passed direction it is not disturbed when the phone rotates at the stride rhythm (thigh
 *    pocket, swinging hand): on a synthetic walk with the phone swinging ±30° per stride, the projection lost 24 % of
 *    the steps, the magnitude 0.9 %, and both gave the same counts on every steady orientation.
 * 3. A second high-pass removes the slow drift left when the phone is turned (the gravity estimate lags for a
 *    moment), then a 2-stage low-pass (~4 Hz) keeps the step rhythm (1.3-3.5 Hz) and removes vibrations.
 * 4. Step candidates: rising crossings of an adaptive threshold (a fraction of the recent signal level, never below
 *    an absolute floor so that a still phone gives nothing), re-armed only after the signal went back below a lower
 *    level (hysteresis), at least `minIntervalMs` apart.
 * 5. Rhythm: a candidate becomes a step only when it belongs to `rhythmIntervals` consecutive intervals that agree
 *    within ±`rhythmTolerance` of their median. The first steps of a walk are held until the rhythm is confirmed,
 *    then released together; isolated shakes, bumps and orientation changes never form a rhythm and are dropped.
 *    More than `maxIntervalMs` without a candidate ends the rhythm.
 */

export interface MotionSample {
  /** Sample time, ms. */
  t: number;
  /** accelerationIncludingGravity, m/s², device axes. */
  ax: number;
  ay: number;
  az: number;
}

export interface StepDetectorOptions {
  /** Shortest interval between two steps (240 steps/min). */
  minIntervalMs?: number;
  /** Longest interval between two steps of the same rhythm (30 steps/min). */
  maxIntervalMs?: number;
  /** Consecutive regular intervals needed to confirm steps. */
  rhythmIntervals?: number;
  /** Allowed deviation of each interval from the median of the rhythm window (0.35 = ±35 %). */
  rhythmTolerance?: number;
  /** Absolute floor of the detection threshold, m/s² (above the noise of a phone held still). */
  minThreshold?: number;
  /** Threshold as a fraction of the recent mean absolute signal. */
  thresholdRatio?: number;
  gravityTimeConstantMs?: number;
  highPassTimeConstantMs?: number;
  smoothingCutoffHz?: number;
  /** Mean signal level memory. */
  levelTimeConstantMs?: number;
  /** A longer silence between samples (page in the background, sensor paused) restarts the filters. */
  maxSampleGapMs?: number;
}

export interface StepDetector {
  /** Feeds one sample; returns the number of steps confirmed by it (often 0, several when a rhythm is confirmed). */
  push(sample: MotionSample): number;
  /** Steps confirmed since the creation or the last reset. */
  total(): number;
  /** Current cadence (steps/min) from the median of the recent intervals; null when not stepping now. */
  cadenceSpm(now: number): number | null;
  reset(): void;
}

export const DEFAULT_STEP_DETECTOR_OPTIONS: Required<StepDetectorOptions> = {
  minIntervalMs: 250,
  maxIntervalMs: 2_000,
  rhythmIntervals: 4,
  rhythmTolerance: 0.35,
  minThreshold: 0.5,
  thresholdRatio: 0.6,
  gravityTimeConstantMs: 1_000,
  highPassTimeConstantMs: 500,
  smoothingCutoffHz: 4,
  levelTimeConstantMs: 1_500,
  maxSampleGapMs: 250,
};

/** Share of the threshold, below zero, the signal must reach before the next candidate (hysteresis). */
const REARM_RATIO = 0.3;
/** Step times kept for the cadence. */
const CADENCE_HISTORY = 16;

interface Candidate {
  t: number;
  counted: boolean;
}

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** Exponential smoothing factor for a time constant, from the real time step. */
const smoothing = (dtMs: number, timeConstantMs: number) => 1 - Math.exp(-dtMs / timeConstantMs);

export function createStepDetector(options: StepDetectorOptions = {}): StepDetector {
  const o: Required<StepDetectorOptions> = { ...DEFAULT_STEP_DETECTOR_OPTIONS, ...options };
  const smoothingTimeConstantMs = 1000 / (2 * Math.PI * o.smoothingCutoffHz);

  let count = 0;
  let lastT: number | null = null;
  let gx = 0;
  let gy = 0;
  let gz = 0;
  let baseline = 0;
  let smooth1 = 0;
  let smooth2 = 0;
  let level = 0;
  let armed = false;
  let lastCandidateT: number | null = null;
  let candidates: Candidate[] = [];
  let stepTimes: number[] = [];

  /** (Re)starts the filters on a sample. Pending candidates are dropped: a rhythm never spans a silence. */
  const restart = (sample: MotionSample) => {
    lastT = sample.t;
    gx = sample.ax;
    gy = sample.ay;
    gz = sample.az;
    baseline = 0;
    smooth1 = 0;
    smooth2 = 0;
    level = 0;
    armed = false;
    lastCandidateT = null;
    candidates = [];
  };

  const isRegular = (window: readonly Candidate[]) => {
    const intervals = window.slice(1).map((candidate, i) => candidate.t - window[i].t);
    const reference = median(intervals);
    return intervals.every((interval) => Math.abs(interval - reference) <= o.rhythmTolerance * reference);
  };

  const onCandidate = (t: number): number => {
    if (lastCandidateT !== null) {
      const interval = t - lastCandidateT;
      // Too close to the previous candidate: the same step (or a vibration), keep the first one
      if (interval < o.minIntervalMs) return 0;
      // Too long: the previous rhythm is over, unconfirmed candidates are dropped
      if (interval > o.maxIntervalMs) candidates = [];
    }
    lastCandidateT = t;
    candidates.push({ t, counted: false });
    const windowSize = o.rhythmIntervals + 1;
    if (candidates.length > windowSize) candidates.shift();
    if (candidates.length < windowSize || !isRegular(candidates)) return 0;

    let released = 0;
    for (const candidate of candidates) {
      if (candidate.counted) continue;
      candidate.counted = true;
      stepTimes.push(candidate.t);
      released++;
    }
    if (stepTimes.length > CADENCE_HISTORY) stepTimes = stepTimes.slice(-CADENCE_HISTORY);
    count += released;
    return released;
  };

  return {
    push(sample) {
      if (![sample.t, sample.ax, sample.ay, sample.az].every(Number.isFinite)) return 0;
      if (lastT === null || sample.t - lastT > o.maxSampleGapMs) {
        restart(sample);
        return 0;
      }
      const dtMs = sample.t - lastT;
      if (dtMs <= 0) return 0;
      lastT = sample.t;

      const kGravity = smoothing(dtMs, o.gravityTimeConstantMs);
      gx += kGravity * (sample.ax - gx);
      gy += kGravity * (sample.ay - gy);
      gz += kGravity * (sample.az - gz);
      const vertical = Math.hypot(sample.ax, sample.ay, sample.az) - Math.hypot(gx, gy, gz);

      baseline += smoothing(dtMs, o.highPassTimeConstantMs) * (vertical - baseline);
      const kSmooth = smoothing(dtMs, smoothingTimeConstantMs);
      smooth1 += kSmooth * (vertical - baseline - smooth1);
      smooth2 += kSmooth * (smooth1 - smooth2);
      const signal = smooth2;

      level += smoothing(dtMs, o.levelTimeConstantMs) * (Math.abs(signal) - level);
      const threshold = Math.max(o.minThreshold, o.thresholdRatio * level);
      if (signal < -REARM_RATIO * threshold) armed = true;
      if (armed && signal > threshold) {
        armed = false;
        return onCandidate(sample.t);
      }
      return 0;
    },

    total() {
      return count;
    },

    cadenceSpm(now) {
      if (!Number.isFinite(now) || stepTimes.length === 0) return null;
      const last = stepTimes[stepTimes.length - 1];
      if (now - last > o.maxIntervalMs) return null;
      const intervals: number[] = [];
      for (let i = stepTimes.length - 1; i > 0; i--) {
        const interval = stepTimes[i] - stepTimes[i - 1];
        // Only the current rhythm: stop at the previous silence
        if (interval > o.maxIntervalMs) break;
        intervals.push(interval);
      }
      if (intervals.length < o.rhythmIntervals) return null;
      const typical = median(intervals);
      return typical > 0 ? 60_000 / typical : null;
    },

    reset() {
      count = 0;
      lastT = null;
      candidates = [];
      stepTimes = [];
      lastCandidateT = null;
      armed = false;
    },
  };
}
