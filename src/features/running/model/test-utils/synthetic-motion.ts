/**
 * Test helpers: deterministic synthetic accelerometer signals (step detector) and GPS stop-and-go sequences
 * (auto pause). Everything is drawn from a seeded PRNG: the same seed always gives the same signal.
 *
 * Accelerometer model: the body acceleration of a gait is written in a world frame (up, forward, left), gravity is
 * added on "up" (a phone at rest reads +9.81 m/s² along the axis pointing up), and the vector is rotated into the
 * device axes by the carrying orientation. Gaussian noise is added per axis.
 */
import { fromLocal } from "../geo";

import type { MotionSample } from "../step-detector";

export const GRAVITY = 9.80665;

/** Mulberry32 PRNG in [0, 1). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let r = state;
    r = Math.imul(r ^ (r >>> 15), r | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Standard normal numbers (Box-Muller). */
export function seededNormal(seed: number): () => number {
  const uniform = seededRandom(seed);
  return () => {
    const u1 = Math.max(uniform(), 1e-12);
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * uniform());
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Orientations
// ---------------------------------------------------------------------------------------------------------------

/** Row-major 3x3 matrix. */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number];

const DEG = Math.PI / 180;

export function rotationX(deg: number): Mat3 {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

export function rotationY(deg: number): Mat3 {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

export function rotationZ(deg: number): Mat3 {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

export function multiply(a: Mat3, b: Mat3): Mat3 {
  const m = (r: number, c: number) => a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  return [m(0, 0), m(0, 1), m(0, 2), m(1, 0), m(1, 1), m(1, 2), m(2, 0), m(2, 1), m(2, 2)];
}

/**
 * World (up, forward, left) to device axes for a phone held upright in portrait in front of the runner:
 * up = device +y, forward = device -z (the screen faces the runner), left = device -x.
 */
const UPRIGHT: Mat3 = [0, 0, -1, 1, 0, 0, 0, -1, 0];

/** Hand: upright, tilted 20° back to read the screen. Gravity mostly on y. */
export const HAND: Mat3 = multiply(rotationX(20), UPRIGHT);
/** Pocket (as specified for the tests): gravity mostly on z, slightly twisted. */
export const POCKET: Mat3 = multiply(rotationY(15), multiply(rotationX(80), UPRIGHT));
/** Armband: tilted 45° between y and z, slightly rotated. */
export const ARMBAND: Mat3 = multiply(rotationZ(10), multiply(rotationX(45), UPRIGHT));

const apply = (m: Mat3, v: readonly [number, number, number]): [number, number, number] => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];

/** Gravity component (device frame) of an orientation, e.g. to check which axis carries it. */
export function gravityInDevice(orientation: Mat3): [number, number, number] {
  return apply(orientation, [GRAVITY, 0, 0]);
}

// ---------------------------------------------------------------------------------------------------------------
// Gait
// ---------------------------------------------------------------------------------------------------------------

export type Gait = "walk" | "run";

const STANCE = 0.65;
const FLIGHT_ACCELERATION = -0.9 * GRAVITY;

const impact = (phase: number) => (phase < 0.06 ? 5 * Math.sin((Math.PI * phase) / 0.06) : 0);
const stancePulse = (phase: number) => Math.sin((Math.PI * phase) / STANCE);

/** Height of the stance pulse for which one running step has no mean vertical acceleration (no drift upwards). */
const RUN_STANCE_PEAK = (() => {
  const n = 10_000;
  let stanceArea = 0;
  let rest = 0;
  for (let i = 0; i < n; i++) {
    const phase = (i + 0.5) / n;
    if (phase < STANCE) {
      stanceArea += stancePulse(phase) / n;
      rest += impact(phase) / n;
    } else rest += FLIGHT_ACCELERATION / n;
  }
  return -rest / stanceArea;
})();

/** Running vertical acceleration over one step (phase 0..1): impact, stance push, then flight (near free fall). */
const runVertical = (phase: number) => (phase >= STANCE ? FLIGHT_ACCELERATION : RUN_STANCE_PEAK * stancePulse(phase) + impact(phase));

/** Body acceleration (up, forward, left) for step `k` at `phase` of the step. */
function bodyAcceleration(gait: Gait, k: number, phase: number, amplitude: number): [number, number, number] {
  const sway = Math.sin(Math.PI * (k + phase)); // half the step frequency: one side, then the other
  if (gait === "walk") {
    const up = 2.2 * Math.sin(2 * Math.PI * phase) + 0.55 * Math.sin(4 * Math.PI * phase + 0.6);
    return [amplitude * up, amplitude * 1.2 * Math.sin(2 * Math.PI * phase + 1.2), amplitude * 0.8 * sway];
  }
  const up = runVertical(phase);
  const forward = phase < STANCE ? -3 * Math.sin((2 * Math.PI * phase) / STANCE) : 0;
  return [amplitude * up, amplitude * forward, amplitude * 1.5 * sway];
}

export interface GaitOptions {
  seed: number;
  gait: Gait;
  stepHz: number;
  durationMs: number;
  /** World to device rotation, possibly changing with time (ms since the start of the gait). */
  orientation: Mat3 | ((ms: number) => Mat3);
  /** Scale of the body acceleration reaching the phone (a hand damps it). Default 1. */
  amplitude?: number;
  sampleHz?: number;
  /** Per axis, m/s². Default 0.3. */
  noiseSigma?: number;
  /** Relative standard deviation of the step intervals. Default 0.04. */
  intervalJitter?: number;
  /** Phone held still before the gait starts. Default 2 s. */
  leadInMs?: number;
  /** Extra acceleration of the phone in the world frame (up, forward, left), e.g. moving it to a pocket. */
  extra?: (ms: number) => [number, number, number];
  /**
   * Trouser pocket: the steps of the leg without the phone reach it weaker. Every second step is scaled by
   * 1 - sideAsymmetry (0 = both steps alike, the default).
   */
  sideAsymmetry?: number;
  /** Trouser pocket: vertical swing of the thigh, once per stride (two steps), m/s². Default 0. */
  strideBounce?: number;
  startT?: number;
}

export interface SyntheticMotion {
  samples: MotionSample[];
  /** Steps whose vertical peak happened within the signal. */
  steps: number;
  /** Start time of each step. */
  stepTimes: number[];
}

export function synthesizeGait(options: GaitOptions): SyntheticMotion {
  const normal = seededNormal(options.seed);
  const sampleMs = 1000 / (options.sampleHz ?? 50);
  const sigma = options.noiseSigma ?? 0.3;
  const jitter = options.intervalJitter ?? 0.04;
  const amplitude = options.amplitude ?? 1;
  const leadIn = options.leadInMs ?? 2000;
  const startT = options.startT ?? 1_000_000;
  const orientationAt = typeof options.orientation === "function" ? options.orientation : () => options.orientation as Mat3;

  // Step boundaries (ms since the start of the gait)
  const nominal = 1000 / options.stepHz;
  const bounds = [0];
  while (bounds[bounds.length - 1] < options.durationMs) {
    const interval = nominal * Math.min(Math.max(1 + jitter * normal(), 0.85), 1.15);
    bounds.push(bounds[bounds.length - 1] + interval);
  }
  // A step counts when its vertical peak (first half of the step) is inside the signal
  const stepTimes = bounds.slice(0, -1).filter((start, i) => start + 0.5 * (bounds[i + 1] - start) <= options.durationMs);

  const samples: MotionSample[] = [];
  let k = 0;
  const total = leadIn + options.durationMs;
  for (let ms = 0; ms <= total; ms += sampleMs) {
    const gaitMs = ms - leadIn;
    let body: [number, number, number] = [0, 0, 0];
    if (gaitMs >= 0 && gaitMs < options.durationMs) {
      while (k < bounds.length - 2 && gaitMs >= bounds[k + 1]) k++;
      const phase = (gaitMs - bounds[k]) / (bounds[k + 1] - bounds[k]);
      const side = k % 2 === 1 ? 1 - (options.sideAsymmetry ?? 0) : 1;
      body = bodyAcceleration(options.gait, k, phase, amplitude * side);
      body[0] += (options.strideBounce ?? 0) * Math.sin(Math.PI * (k + phase));
    }
    const extra = options.extra ? options.extra(gaitMs) : [0, 0, 0];
    const world: [number, number, number] = [GRAVITY + body[0] + extra[0], body[1] + extra[1], body[2] + extra[2]];
    const [ax, ay, az] = apply(orientationAt(gaitMs), world);
    // Small timing jitter of the sensor events, kept increasing
    const t = startT + ms + 0.1 * sampleMs * normal();
    samples.push({ t, ax: ax + sigma * normal(), ay: ay + sigma * normal(), az: az + sigma * normal() });
  }
  for (let i = 1; i < samples.length; i++) {
    if (samples[i].t <= samples[i - 1].t) samples[i] = { ...samples[i], t: samples[i - 1].t + 1 };
  }
  return { samples, steps: stepTimes.length, stepTimes: stepTimes.map((ms) => startT + leadIn + ms) };
}

/** Phone still (on a table or held), noise only. */
export function stillPhone(seed: number, durationMs: number, orientation: Mat3, noiseSigma = 0.05, sampleHz = 50): MotionSample[] {
  return synthesizeGait({ seed, gait: "walk", stepHz: 1, durationMs: 0, orientation, noiseSigma, sampleHz, leadInMs: durationMs }).samples;
}

/**
 * Phone still with isolated shakes: short bursts (0.3-0.5 s, 6-9 Hz, 6-14 m/s² in a random direction) separated by
 * 2.5 to 8 s.
 */
export function shakenPhone(seed: number, durationMs: number, orientation: Mat3, sampleHz = 50): MotionSample[] {
  const random = seededRandom(seed + 1);
  const shakes: Array<{ at: number; length: number; hz: number; amplitude: number; direction: [number, number, number] }> = [];
  for (let at = 1500 + random() * 2000; at < durationMs - 600; at += 2500 + random() * 5500) {
    const theta = random() * 2 * Math.PI;
    const z = random() * 2 - 1;
    const r = Math.sqrt(1 - z * z);
    shakes.push({
      at,
      length: 300 + random() * 200,
      hz: 6 + random() * 3,
      amplitude: 6 + random() * 8,
      direction: [z, r * Math.cos(theta), r * Math.sin(theta)],
    });
  }
  const extra = (ms: number): [number, number, number] => {
    const leadMs = ms + durationMs; // gait of length 0, everything happens in the lead-in
    const shake = shakes.find((s) => leadMs >= s.at && leadMs < s.at + s.length);
    if (!shake) return [0, 0, 0];
    const value = shake.amplitude * Math.sin(2 * Math.PI * shake.hz * ((leadMs - shake.at) / 1000));
    return [value * shake.direction[0], value * shake.direction[1], value * shake.direction[2]];
  };
  return synthesizeGait({ seed, gait: "walk", stepHz: 1, durationMs: 0, orientation, noiseSigma: 0.1, sampleHz, leadInMs: durationMs, extra }).samples;
}

// ---------------------------------------------------------------------------------------------------------------
// GPS stop-and-go (auto pause)
// ---------------------------------------------------------------------------------------------------------------

export interface GpsPhase {
  durationMs: number;
  /** Speed at the start and at the end of the phase (linear change), m/s. */
  fromMps: number;
  toMps: number;
}

export interface GpsSequenceOptions {
  seed: number;
  phases: GpsPhase[];
  startT?: number;
  intervalMs?: number;
  /** AR(1) position noise: standard deviation per axis (m) and correlation between consecutive fixes. */
  noiseSigmaM?: number;
  noiseRho?: number;
  accuracy?: number | null;
  /** Standard deviation of the reported speed; null speed when `reportSpeed` is false. */
  speedNoiseMps?: number;
  reportSpeed?: boolean;
  headingDeg?: number;
}

export interface GpsSample {
  t: number;
  lat: number;
  lon: number;
  accuracy: number | null;
  speed: number | null;
  /** True speed, for the assertions. */
  trueSpeed: number;
}

const ORIGIN = { lat: 45.764, lon: 4.8357 };

export function gpsSequence(options: GpsSequenceOptions): GpsSample[] {
  const normal = seededNormal(options.seed);
  const intervalMs = options.intervalMs ?? 1000;
  const sigma = options.noiseSigmaM ?? 3;
  const rho = options.noiseRho ?? 0.9;
  const innovation = sigma * Math.sqrt(1 - rho * rho);
  const heading = (options.headingDeg ?? 30) * DEG;
  const startT = options.startT ?? 1_700_000_000_000;
  const total = options.phases.reduce((sum, phase) => sum + phase.durationMs, 0);

  const speedAt = (ms: number) => {
    let offset = 0;
    for (const phase of options.phases) {
      if (ms <= offset + phase.durationMs) return phase.fromMps + ((ms - offset) / phase.durationMs) * (phase.toMps - phase.fromMps);
      offset += phase.durationMs;
    }
    return 0;
  };

  const samples: GpsSample[] = [];
  let along = 0;
  let nx = sigma * normal();
  let ny = sigma * normal();
  const substeps = 10;
  for (let ms = 0; ms <= total; ms += intervalMs) {
    if (ms > 0) {
      // Integrate the speed between fixes
      for (let i = 0; i < substeps; i++) {
        along += (speedAt(ms - intervalMs + ((i + 0.5) * intervalMs) / substeps) * intervalMs) / substeps / 1000;
      }
      nx = rho * nx + innovation * normal();
      ny = rho * ny + innovation * normal();
    }
    const position = fromLocal(ORIGIN, along * Math.sin(heading) + nx, along * Math.cos(heading) + ny);
    const trueSpeed = speedAt(ms);
    const reported = options.reportSpeed === false ? null : Math.max(0, trueSpeed + (options.speedNoiseMps ?? 0.15) * normal());
    const accuracy = options.accuracy === undefined ? 5 : options.accuracy;
    samples.push({ t: startT + ms, lat: position.lat, lon: position.lon, accuracy, speed: reported, trueSpeed });
  }
  return samples;
}
