import { describe, expect, it } from "vitest";

import {
  ARMBAND,
  HAND,
  POCKET,
  gravityInDevice,
  multiply,
  rotationX,
  rotationY,
  shakenPhone,
  stillPhone,
  synthesizeGait,
} from "./test-utils/synthetic-motion";
import { createStepDetector, lagCorrelation } from "./step-detector";

import type { Mat3 } from "./test-utils/synthetic-motion";
import type { MotionSample } from "./step-detector";

const UPRIGHT: Mat3 = [0, 0, -1, 1, 0, 0, 0, -1, 0];

function countSteps(samples: readonly MotionSample[]) {
  const detector = createStepDetector();
  let returned = 0;
  for (const sample of samples) returned += detector.push(sample);
  expect(returned).toBe(detector.total());
  return detector;
}

const relativeError = (counted: number, truth: number) => (counted - truth) / truth;

/** Carrying positions; the hand damps the body acceleration reaching the phone. */
const PLACES = [
  { name: "hand (gravity on y)", orientation: HAND, amplitude: 0.7 },
  { name: "pocket (gravity mostly on z)", orientation: POCKET, amplitude: 1 },
  { name: "armband (tilted 45°)", orientation: ARMBAND, amplitude: 0.9 },
];

describe("synthetic carrying positions", () => {
  it("puts gravity on the intended device axes", () => {
    const [hx, hy, hz] = gravityInDevice(HAND);
    expect(Math.abs(hy)).toBeGreaterThan(Math.abs(hx) + Math.abs(hz));
    const [px, py, pz] = gravityInDevice(POCKET);
    expect(Math.abs(pz)).toBeGreaterThan(Math.abs(px) + Math.abs(py));
    const [, ay, az] = gravityInDevice(ARMBAND);
    expect(Math.abs(ay)).toBeCloseTo(Math.abs(az), 0);
  });
});

describe("createStepDetector", () => {
  for (const gait of [
    { gait: "walk" as const, stepHz: 1.8 },
    { gait: "run" as const, stepHz: 2.8 },
  ]) {
    for (const place of PLACES) {
      it(`counts ${gait.gait} at ${gait.stepHz} Hz in the ${place.name} within ±5 %`, () => {
        for (const [seed, sampleHz] of [
          [11, 50],
          [23, 60],
          [37, 25],
        ]) {
          const { orientation, amplitude } = place;
          const motion = synthesizeGait({ seed, ...gait, durationMs: 60_000, orientation, amplitude, sampleHz });
          const detector = countSteps(motion.samples);
          expect(Math.abs(relativeError(detector.total(), motion.steps))).toBeLessThanOrEqual(0.05);
        }
      });
    }
  }

  it("follows a walk that turns into a run", () => {
    const walk = synthesizeGait({ seed: 5, gait: "walk", stepHz: 1.8, durationMs: 30_000, orientation: POCKET });
    const lastT = walk.samples[walk.samples.length - 1].t;
    const run = synthesizeGait({ seed: 6, gait: "run", stepHz: 2.8, durationMs: 30_000, orientation: POCKET, leadInMs: 0, startT: lastT + 20 });
    const detector = countSteps([...walk.samples, ...run.samples]);
    expect(Math.abs(relativeError(detector.total(), walk.steps + run.steps))).toBeLessThanOrEqual(0.05);
  });

  it("counts nothing on a still phone", () => {
    for (const orientation of [HAND, POCKET, ARMBAND]) {
      expect(countSteps(stillPhone(3, 120_000, orientation, 0.1)).total()).toBe(0);
      // Much noisier than a real accelerometer at rest
      expect(countSteps(stillPhone(4, 120_000, orientation, 0.5)).total()).toBe(0);
    }
  });

  it("drops random isolated shakes (at most 2 steps)", () => {
    for (let seed = 1; seed <= 10; seed++) {
      for (const orientation of [HAND, POCKET, ARMBAND]) {
        expect(countSteps(shakenPhone(seed, 120_000, orientation)).total()).toBeLessThanOrEqual(2);
      }
    }
  });

  it("does not create a burst when the phone goes from the hand to a pocket mid-run", () => {
    const t0 = 30_000;
    const length = 800;
    const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
    const orientation = (ms: number) => {
      const s = ease((ms - t0) / length);
      return multiply(rotationY(15 * s), multiply(rotationX(20 + 60 * s), UPRIGHT));
    };
    // The phone is also moved 40 cm down while turning
    const extra = (ms: number): [number, number, number] =>
      ms >= t0 && ms < t0 + length ? [-3.9 * Math.sin((2 * Math.PI * (ms - t0)) / length), 0, 0] : [0, 0, 0];

    for (const [seed, gait, stepHz] of [
      [13, "run", 2.8],
      [17, "walk", 1.8],
    ] as const) {
      const motion = synthesizeGait({ seed, gait, stepHz, durationMs: 60_000, orientation, extra, amplitude: 0.85 });
      const detector = createStepDetector();
      let confirmed = 0;
      for (const sample of motion.samples) {
        confirmed += detector.push(sample);
        // Never more steps than the steps really started so far (+2): no burst of invented steps
        const started = motion.stepTimes.filter((t) => t <= sample.t).length;
        expect(confirmed).toBeLessThanOrEqual(started + 2);
      }
      expect(Math.abs(relativeError(detector.total(), motion.steps))).toBeLessThanOrEqual(0.05);
    }
  });

  describe("trouser pocket: the thigh swings once per stride", () => {
    /** Steps counted, the GPS speed (m/s) given before every sample when not null. */
    const countWith = (samples: readonly MotionSample[], speedMps: number | null) => {
      const detector = createStepDetector();
      for (const sample of samples) {
        if (speedMps !== null) detector.speedHint(speedMps, sample.t);
        detector.push(sample);
      }
      return detector;
    };

    it("counts both steps when the swing lifts one step out of two (a level threshold saw only the lifted ones)", () => {
      for (const [seed, gait, stepHz, sideAsymmetry, strideBounce] of [
        [11, "walk", 1.9, 0, 1.5],
        [23, "walk", 1.9, 0.5, 1.5],
        [37, "walk", 1.9, 0.5, 3],
        [11, "run", 2.8, 0.5, 3],
      ] as const) {
        const motion = synthesizeGait({ seed, gait, stepHz, durationMs: 60_000, orientation: POCKET, sideAsymmetry, strideBounce });
        expect(Math.abs(relativeError(countWith(motion.samples, null).total(), motion.steps))).toBeLessThanOrEqual(0.05);
      }
    });

    it("counts the weak steps seen only now and then as steps, not as a broken rhythm", () => {
      for (const seed of [11, 23, 37]) {
        const motion = synthesizeGait({ seed, gait: "walk", stepHz: 1.9, durationMs: 60_000, orientation: POCKET, sideAsymmetry: 0.7, strideBounce: 1.5 });
        expect(Math.abs(relativeError(countWith(motion.samples, null).total(), motion.steps))).toBeLessThanOrEqual(0.05);
      }
    });

    it("counts two steps per peak when only the strides show, told by the GPS speed (63 per minute at 5.4 km/h = 1.43 m steps)", () => {
      for (const seed of [11, 23, 37]) {
        const motion = synthesizeGait({ seed, gait: "walk", stepHz: 1.9, durationMs: 60_000, orientation: POCKET, sideAsymmetry: 0.8, strideBounce: 3 });
        // Without a speed, this signal is too close to one step per peak to tell: counted as such (half)
        expect(relativeError(countWith(motion.samples, null).total(), motion.steps)).toBeLessThan(-0.4);
        const detector = countWith(motion.samples, 1.5);
        expect(Math.abs(relativeError(detector.total(), motion.steps))).toBeLessThanOrEqual(0.05);
        const cadence = detector.cadenceSpm(motion.samples[motion.samples.length - 1].t);
        expect(Math.abs((cadence as number) - 114) / 114).toBeLessThan(0.08);
      }
    });

    it("keeps one step per peak on a real slow walk, with or without the GPS speed", () => {
      for (const [seed, stepHz, sideAsymmetry] of [
        [11, 1.0, 0],
        [23, 1.2, 0.3],
        [37, 1.4, 0],
      ] as const) {
        const motion = synthesizeGait({ seed, gait: "walk", stepHz, durationMs: 60_000, orientation: POCKET, sideAsymmetry });
        expect(Math.abs(relativeError(countWith(motion.samples, null).total(), motion.steps))).toBeLessThanOrEqual(0.05);
        // 0.6 m steps at this rhythm
        expect(Math.abs(relativeError(countWith(motion.samples, 0.6 * stepHz).total(), motion.steps))).toBeLessThanOrEqual(0.05);
      }
    });

    it("ignores a GPS speed that is too old", () => {
      const motion = synthesizeGait({ seed: 11, gait: "walk", stepHz: 1.9, durationMs: 30_000, orientation: POCKET, sideAsymmetry: 0.8, strideBounce: 3 });
      const detector = createStepDetector();
      detector.speedHint(1.5, motion.samples[0].t - 60_000);
      for (const sample of motion.samples) detector.push(sample);
      expect(relativeError(detector.total(), motion.steps)).toBeLessThan(-0.4);
    });
  });

  it("measures the correlation of the signal with itself later", () => {
    const points = Array.from({ length: 300 }, (_, i) => ({ t: i * 20, v: Math.sin((2 * Math.PI * i * 20) / 1000) }));
    expect(lagCorrelation(points, 0, 5_980, 500) as number).toBeLessThan(-0.99);
    expect(lagCorrelation(points, 0, 5_980, 1000) as number).toBeGreaterThan(0.99);
    expect(lagCorrelation(points, 0, 100, 500)).toBeNull();
  });

  it("reports the cadence while stepping and null after a stop", () => {
    const motion = synthesizeGait({ seed: 9, gait: "run", stepHz: 2.8, durationMs: 30_000, orientation: ARMBAND, intervalJitter: 0.02 });
    const detector = countSteps(motion.samples);
    const end = motion.samples[motion.samples.length - 1].t;
    const cadence = detector.cadenceSpm(end);
    expect(cadence).not.toBeNull();
    expect(Math.abs((cadence as number) - 168) / 168).toBeLessThan(0.05);
    expect(detector.cadenceSpm(end + 5_000)).toBeNull();
    expect(detector.cadenceSpm(Number.NaN)).toBeNull();
    expect(createStepDetector().cadenceSpm(end)).toBeNull();
  });

  it("ignores invalid and backwards samples, restarts after a silence and resets", () => {
    const detector = createStepDetector();
    expect(detector.push({ t: Number.NaN, ax: 0, ay: 9.8, az: 0 })).toBe(0);
    expect(detector.push({ t: 1000, ax: Number.POSITIVE_INFINITY, ay: 9.8, az: 0 })).toBe(0);

    const motion = synthesizeGait({ seed: 21, gait: "walk", stepHz: 1.8, durationMs: 20_000, orientation: POCKET });
    const half = Math.floor(motion.samples.length / 2);
    for (const sample of motion.samples.slice(0, half)) detector.push(sample);
    const before = detector.total();
    expect(before).toBeGreaterThan(0);
    // Old or repeated samples change nothing
    for (const sample of motion.samples.slice(0, 50)) expect(detector.push(sample)).toBe(0);
    expect(detector.total()).toBe(before);

    // A 5 s silence (page in the background): the rhythm restarts, steps are never invented for the silence
    const shifted = motion.samples.slice(half).map((sample) => ({ ...sample, t: sample.t + 5_000 }));
    for (const sample of shifted) detector.push(sample);
    expect(detector.total()).toBeLessThanOrEqual(motion.steps);
    expect(detector.total()).toBeGreaterThan(before);

    detector.reset();
    expect(detector.total()).toBe(0);
    expect(detector.cadenceSpm(shifted[shifted.length - 1].t)).toBeNull();
  });
});
