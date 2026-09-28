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
 * 4. Step candidates: the peaks of the signal, each one confirmed when the signal has risen from the previous trough
 *    and fallen again by an adaptive swing (a fraction of the recent signal level, never below an absolute floor so that
 *    a still phone gives nothing), at least `minIntervalMs` apart. A peak is judged against its own troughs, not
 *    against a level: in a trouser pocket the thigh swings once per stride and lifts one step out of two, so a level
 *    threshold saw only the lifted steps (one per stride, half the steps: 63 steps/min on a 5.4 km/h walk).
 * 5. Rhythm: a candidate becomes a step only when it belongs to `rhythmIntervals` consecutive intervals that agree
 *    within ±`rhythmTolerance` of their median. The first steps of a walk are held until the rhythm is confirmed,
 *    then released together; isolated shakes, bumps and orientation changes never form a rhythm and are dropped.
 *    More than `maxIntervalMs` without a candidate ends the rhythm.
 * 6. Strides: when the thigh swing dominates (or the other leg barely reaches the phone), the weaker step is not a
 *    peak at all and the rhythm found is one per stride. A rhythm slower than `strideMinIntervalMs` (86 per minute,
 *    a very slow walk) is checked, and each peak of a stride rhythm counts two steps, the second one halfway:
 *    - with a recent GPS speed, by the step length it would mean: nobody walks with steps longer than
 *      `maxStepLengthM` at such a slow rhythm (63 per minute at 5.4 km/h would be 1.43 m steps), and a stride shorter
 *      than `minStrideLengthM` would be a shuffle of 30 cm steps;
 *    - otherwise (treadmill, no GPS, a length in between) by the shape of the signal: a real step repeats nothing at
 *      half its interval (the signal there is in the opposite phase, correlation near -1), a stride does (the other
 *      leg's step: correlation clearly above that).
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
  /** Absolute floor of the rise and fall around a peak, m/s² (above the noise of a phone held still). */
  minSwing?: number;
  /** Rise and fall around a peak as a fraction of the recent mean absolute signal. */
  swingRatio?: number;
  gravityTimeConstantMs?: number;
  highPassTimeConstantMs?: number;
  smoothingCutoffHz?: number;
  /** Mean signal level memory. */
  levelTimeConstantMs?: number;
  /** A rhythm with intervals at least this long may be one peak per stride (two steps). */
  strideMinIntervalMs?: number;
  /** Correlation of the signal with itself half an interval later above which the rhythm is one of strides. */
  strideCorrelation?: number;
  /** With a GPS speed: a slow rhythm whose intervals would be steps longer than this is one of strides (m). */
  maxStepLengthM?: number;
  /** ...and one whose intervals would be strides shorter than this is one of steps (m). */
  minStrideLengthM?: number;
  /** A speed given with speedHint() is used for this long. */
  speedHintMaxAgeMs?: number;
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
  /** Current ground speed (GPS, m/s) at `at` (the time base of the samples), null when unknown: helps tell steps from strides. */
  speedHint(speedMps: number | null, at: number): void;
  reset(): void;
}

export const DEFAULT_STEP_DETECTOR_OPTIONS: Required<StepDetectorOptions> = {
  minIntervalMs: 250,
  maxIntervalMs: 2_000,
  rhythmIntervals: 4,
  rhythmTolerance: 0.35,
  minSwing: 1,
  swingRatio: 0.8,
  gravityTimeConstantMs: 1_000,
  highPassTimeConstantMs: 500,
  smoothingCutoffHz: 4,
  levelTimeConstantMs: 1_500,
  strideMinIntervalMs: 700,
  strideCorrelation: -0.65,
  maxStepLengthM: 1,
  minStrideLengthM: 0.6,
  speedHintMaxAgeMs: 10_000,
  maxSampleGapMs: 250,
};

/** Step times kept for the cadence. */
const CADENCE_HISTORY = 16;
/** Filtered signal kept for the stride check: the longest rhythm window (4 intervals of 1.4 s) and a margin. */
const SIGNAL_HISTORY_MS = 7_000;
/** Grid of the correlation, ms. */
const CORRELATION_STEP_MS = 20;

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

interface SignalPoint {
  t: number;
  v: number;
}

/** Signal at `t`, linear between the samples around it (`from` = index to start looking at, returned updated). */
function valueAt(points: readonly SignalPoint[], t: number, from: number): { v: number; index: number } | null {
  let i = from;
  while (i < points.length - 1 && points[i + 1].t < t) i++;
  const a = points[i];
  const b = points[i + 1];
  if (!a || !b || t < a.t || t > b.t) return null;
  const share = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
  return { v: a.v + share * (b.v - a.v), index: i };
}

/** Normalised correlation of the signal over [fromT, toT] with itself `lagMs` later; null without enough signal. */
export function lagCorrelation(points: readonly SignalPoint[], fromT: number, toT: number, lagMs: number): number | null {
  let sumXY = 0;
  let sumXX = 0;
  let sumYY = 0;
  let n = 0;
  let i = 0;
  let j = 0;
  for (let t = fromT; t + lagMs <= toT; t += CORRELATION_STEP_MS) {
    const x = valueAt(points, t, i);
    const y = valueAt(points, t + lagMs, j);
    if (!x || !y) continue;
    i = x.index;
    j = y.index;
    sumXY += x.v * y.v;
    sumXX += x.v * x.v;
    sumYY += y.v * y.v;
    n++;
  }
  if (n < 10 || !(sumXX > 0) || !(sumYY > 0)) return null;
  return sumXY / Math.sqrt(sumXX * sumYY);
}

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
  /** Looking for the next peak (after a trough) or for the next trough (after a peak). */
  let seekingPeak = false;
  let extreme = 0;
  let extremeT = 0;
  let lastCandidateT: number | null = null;
  let candidates: Candidate[] = [];
  let stepTimes: number[] = [];
  let history: SignalPoint[] = [];
  let speed: { mps: number; at: number } | null = null;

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
    seekingPeak = false;
    extreme = 0;
    extremeT = sample.t;
    lastCandidateT = null;
    candidates = [];
    history = [];
  };

  /**
   * The rhythm of a window, or null when it is irregular: every interval within ±`rhythmTolerance` of a base interval,
   * or of twice it (a weak step that formed no peak, counted halfway). The base is the median interval or, when some
   * intervals are about half of the others (the weak steps seen only now and then), half of it. A base whose every
   * interval would be a double is refused: that is a rhythm of strides, for the stride check.
   */
  const rhythmOf = (intervals: readonly number[]): { base: number; multiples: number[] } | null => {
    const reference = median(intervals);
    for (const base of [reference, reference / 2]) {
      if (base < o.minIntervalMs) continue;
      const multiples = intervals.map((interval) => Math.round(interval / base));
      const fits = intervals.every(
        (interval, i) => (multiples[i] === 1 || multiples[i] === 2) && Math.abs(interval - multiples[i] * base) <= o.rhythmTolerance * base,
      );
      if (fits && multiples.includes(1)) return { base, multiples };
    }
    return null;
  };

  /** A rhythm slow enough to be one of strides whose signal repeats at half the interval (the other leg's step). */
  const isStrideRhythm = (window: readonly Candidate[], interval: number) => {
    if (interval < o.strideMinIntervalMs) return false;
    const last = window[window.length - 1].t;
    if (speed && Math.abs(last - speed.at) <= o.speedHintMaxAgeMs) {
      const lengthM = (speed.mps * interval) / 1000;
      if (lengthM > o.maxStepLengthM) return true;
      if (lengthM < o.minStrideLengthM) return false;
    }
    const correlation = lagCorrelation(history, window[0].t, last, interval / 2);
    return correlation !== null && correlation > o.strideCorrelation;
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
    if (candidates.length < windowSize) return 0;
    const rhythm = rhythmOf(candidates.slice(1).map((candidate, i) => candidate.t - candidates[i].t));
    if (!rhythm) return 0;

    const perInterval = isStrideRhythm(candidates, rhythm.base) ? 2 : 1;
    let released = 0;
    candidates.forEach((candidate, i) => {
      if (candidate.counted) return;
      candidate.counted = true;
      // Steps up to this peak; the first peak of the window has no known predecessor, so no step in between
      const steps = (i > 0 ? rhythm.multiples[i - 1] : 1) * perInterval;
      if (i > 0) {
        const from = candidates[i - 1].t;
        // The steps that formed no peak, evenly spaced (for the cadence)
        for (let j = 1; j < steps; j++) stepTimes.push(from + (j * (candidate.t - from)) / steps);
      }
      stepTimes.push(candidate.t);
      released += steps;
    });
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

      history.push({ t: sample.t, v: signal });
      if (history[0].t < sample.t - SIGNAL_HISTORY_MS) {
        const keep = history.findIndex((point) => point.t >= sample.t - SIGNAL_HISTORY_MS);
        history = history.slice(keep);
      }

      level += smoothing(dtMs, o.levelTimeConstantMs) * (Math.abs(signal) - level);
      const swing = Math.max(o.minSwing, o.swingRatio * level);
      if (seekingPeak) {
        if (signal > extreme) {
          extreme = signal;
          extremeT = sample.t;
        } else if (signal < extreme - swing) {
          // The highest point since the last trough was a peak: a step candidate at its time
          const peakT = extremeT;
          seekingPeak = false;
          extreme = signal;
          extremeT = sample.t;
          return onCandidate(peakT);
        }
      } else if (signal < extreme) {
        extreme = signal;
        extremeT = sample.t;
      } else if (signal > extreme + swing) {
        seekingPeak = true;
        extreme = signal;
        extremeT = sample.t;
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

    speedHint(speedMps, at) {
      speed = speedMps !== null && Number.isFinite(speedMps) && speedMps >= 0 && Number.isFinite(at) ? { mps: speedMps, at } : null;
    },

    reset() {
      count = 0;
      lastT = null;
      candidates = [];
      stepTimes = [];
      history = [];
      speed = null;
      lastCandidateT = null;
      seekingPeak = false;
    },
  };
}
