/**
 * Distance accuracy of the engine on synthetic GPS noise (deterministic: every track comes from a seeded PRNG).
 *
 * Reported accuracies follow the RawFix convention (radius of 68 % confidence): for a per-axis noise σ the 68 %
 * radius is about 1.5 σ, so σ = 5 m fixes report 8 m and σ = 3 m fixes report 5 m.
 * Each scenario is checked on one fixed seed (the mandatory bound) and on the mean of 20 seeds, so that the result
 * does not depend on a lucky seed.
 */
import { describe, expect, it } from "vitest";

import { replay } from "./track-engine";
import { addNoise, pathLength, samplePath, simpleRun, testRunConfig, toFixes, trackLoop } from "./test-utils/synthetic-track";

import type { NoiseOptions, PathPiece } from "./test-utils/synthetic-track";

const SEEDS = Array.from({ length: 20 }, (_, index) => 1000 + index * 7919);

const measure = (pieces: PathPiece[], noise: Omit<NoiseOptions, "seed">, accuracy: number, seed: number) => {
  const samples = addNoise(samplePath(pieces), { ...noise, seed });
  return replay(simpleRun(toFixes(samples, { accuracy })), testRunConfig()).summary.distanceM;
};

const relativeError = (pieces: PathPiece[], noise: Omit<NoiseOptions, "seed">, accuracy: number, seed: number) =>
  (measure(pieces, noise, accuracy, seed) - pathLength(pieces)) / pathLength(pieces);

const meanAbs = (values: number[]) => values.reduce((sum, value) => sum + Math.abs(value), 0) / values.length;

const AR5 = { sigmaM: 5, rho: 0.9 };
const WHITE3 = { sigmaM: 3, rho: 0 };

const straight: PathPiece[] = [{ kind: "line", lengthM: 2000, speedMps: 3 }];
const rightAngle: PathPiece[] = [
  { kind: "line", lengthM: 1000, speedMps: 3 },
  { kind: "turn", angleDeg: 90 },
  { kind: "line", lengthM: 1000, speedMps: 3 },
];
const loop = trackLoop(3.5);
const slowWalk: PathPiece[] = [{ kind: "line", lengthM: 240, speedMps: 0.8 }];

describe("distance under GPS noise", () => {
  it("straight 2 km at 3 m/s with AR(1) noise σ = 5 m, ρ = 0.9: error < 3 %", () => {
    expect(Math.abs(relativeError(straight, AR5, 8, SEEDS[0]))).toBeLessThan(0.03);
    expect(meanAbs(SEEDS.map((seed) => relativeError(straight, AR5, 8, seed)))).toBeLessThan(0.03);
  });

  it("straight 2 km at 3 m/s with independent noise σ = 3 m: error < 3 %", () => {
    expect(Math.abs(relativeError(straight, WHITE3, 5, SEEDS[0]))).toBeLessThan(0.03);
    expect(meanAbs(SEEDS.map((seed) => relativeError(straight, WHITE3, 5, seed)))).toBeLessThan(0.03);
  });

  it("a 90° turn keeps the error < 3 %", () => {
    expect(Math.abs(relativeError(rightAngle, WHITE3, 5, SEEDS[0]))).toBeLessThan(0.03);
    expect(Math.abs(relativeError(rightAngle, AR5, 8, SEEDS[0]))).toBeLessThan(0.03);
    expect(meanAbs(SEEDS.map((seed) => relativeError(rightAngle, AR5, 8, seed)))).toBeLessThan(0.03);
  });

  it("a 400 m track loop keeps the error < 3 %", () => {
    expect(Math.abs(relativeError(loop, WHITE3, 5, SEEDS[0]))).toBeLessThan(0.03);
    expect(meanAbs(SEEDS.map((seed) => relativeError(loop, WHITE3, 5, seed)))).toBeLessThan(0.03);
    // Five laps with the correlated noise
    const fiveLaps = [...loop, ...loop, ...loop, ...loop, ...loop];
    expect(meanAbs(SEEDS.map((seed) => relativeError(fiveLaps, AR5, 8, seed)))).toBeLessThan(0.03);
  });

  it("standing still 10 min with AR(1) noise σ = 5 m counts less than 25 m", () => {
    const still: PathPiece[] = [{ kind: "stand", durationMs: 600_000 }];
    expect(measure(still, AR5, 8, SEEDS[0])).toBeLessThan(25);
    for (const seed of SEEDS) expect(measure(still, AR5, 8, seed)).toBeLessThan(25);
  });

  it("slow walk at 0.8 m/s for 5 min with σ = 3 m stays within 5 %", () => {
    expect(Math.abs(relativeError(slowWalk, WHITE3, 5, SEEDS[0]))).toBeLessThan(0.05);
    expect(meanAbs(SEEDS.map((seed) => relativeError(slowWalk, WHITE3, 5, seed)))).toBeLessThan(0.05);
  });

  it("keeps the corners: city grids (100 m and 50 m blocks, sharp or rounded) and 160° switchbacks", () => {
    const grid = (blockM: number, corners: number, radiusM = 0): PathPiece[] => {
      const pieces: PathPiece[] = [];
      for (let i = 0; i < corners; i++) {
        const angleDeg = i % 2 === 0 ? 90 : -90;
        pieces.push({ kind: "line", lengthM: blockM - 2 * radiusM, speedMps: 3 });
        pieces.push(radiusM > 0 ? { kind: "arc", radiusM, angleDeg, speedMps: 3 } : { kind: "turn", angleDeg });
      }
      pieces.push({ kind: "line", lengthM: blockM, speedMps: 3 });
      return pieces;
    };
    const switchbacks: PathPiece[] = [];
    for (let i = 0; i < 30; i++) switchbacks.push({ kind: "line", lengthM: 30, speedMps: 1.5 }, { kind: "turn", angleDeg: i % 2 === 0 ? 160 : -160 });
    switchbacks.push({ kind: "line", lengthM: 30, speedMps: 1.5 });
    // Clean fixes: chords of 20 to 30 m used to cut every corner (-4.5 % on a 100 m grid, -13 % on 50 m, -47 % on switchbacks)
    for (const pieces of [grid(100, 20), grid(50, 40), grid(100, 20, 4), switchbacks]) {
      expect(Math.abs(relativeError(pieces, { sigmaM: 0 }, 5, 1))).toBeLessThan(0.01);
    }
    // With the slow drift of real GPS
    expect(meanAbs(SEEDS.slice(0, 8).map((seed) => relativeError(grid(100, 20), { sigmaM: 3, rho: 0.9 }, 5, seed)))).toBeLessThan(0.03);
    expect(meanAbs(SEEDS.slice(0, 8).map((seed) => relativeError(grid(50, 40), { sigmaM: 3, rho: 0.9 }, 5, seed)))).toBeLessThan(0.03);
  });

  it("counts a clean track exactly (straight and 400 m loop)", () => {
    expect(Math.abs(relativeError(straight, { sigmaM: 0 }, 5, 1))).toBeLessThan(0.001);
    expect(Math.abs(relativeError(loop, { sigmaM: 0 }, 5, 1))).toBeLessThan(0.01);
  });
});
