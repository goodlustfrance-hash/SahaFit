/**
 * Distance benchmark of the engine (odometer + Kalman filter + fold) on synthetic runs whose true length is known.
 *
 * Every noisy scenario is replayed on BENCH_SEEDS seeds; the table reports the clean error, the mean signed error and
 * the worst absolute error over the seeds. Reported accuracies follow the RawFix convention (68 % radius ≈ 1.5 σ per
 * axis): σ 3 m reports 5 m, σ 5 m reports 8 m. AR(1) noise (ρ 0.9 at 1 Hz) is the slow drift of real GPS.
 * Set BENCH_OUT=<file> to write the table to a file.
 */
import { writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { replay } from "./track-engine";
import { addNoise, pathLength, samplePath, simpleRun, testRunConfig, toFixes, trackLoop } from "./test-utils/synthetic-track";

import type { NoiseOptions, PathPiece } from "./test-utils/synthetic-track";

export const BENCH_SEEDS = Array.from({ length: 12 }, (_, index) => 2027 + index * 7919);

type Noise = Omit<NoiseOptions, "seed"> & { accuracy: number; label: string };

const CLEAN: Noise = { sigmaM: 0, accuracy: 5, label: "clean" };
const WHITE3: Noise = { sigmaM: 3, rho: 0, accuracy: 5, label: "white σ3" };
const AR3: Noise = { sigmaM: 3, rho: 0.9, accuracy: 5, label: "AR σ3" };
const AR5: Noise = { sigmaM: 5, rho: 0.9, accuracy: 8, label: "AR σ5" };

const line = (lengthM: number, speedMps: number): PathPiece => ({ kind: "line", lengthM, speedMps });

/** City grid: `corners` sharp 90° corners every `blockM`, alternating left and right. */
export function cityGrid(blockM: number, corners: number, speedMps = 3): PathPiece[] {
  const pieces: PathPiece[] = [];
  for (let i = 0; i < corners; i++) pieces.push(line(blockM, speedMps), { kind: "turn", angleDeg: i % 2 === 0 ? 90 : -90 });
  pieces.push(line(blockM, speedMps));
  return pieces;
}

/** City grid with rounded corners of radius `radiusM` (a runner does not turn on the spot). */
export function roundedGrid(blockM: number, corners: number, radiusM: number, speedMps = 3): PathPiece[] {
  const pieces: PathPiece[] = [line(blockM - radiusM, speedMps)];
  for (let i = 0; i < corners; i++) {
    pieces.push({ kind: "arc", radiusM, angleDeg: i % 2 === 0 ? 90 : -90, speedMps }, line(blockM - 2 * radiusM, speedMps));
  }
  return pieces;
}

/** Switchback trail: hairpins of `angleDeg` every `legM`, alternating. */
export function switchbacks(legM: number, hairpins: number, speedMps = 1.5, angleDeg = 160): PathPiece[] {
  const pieces: PathPiece[] = [];
  for (let i = 0; i < hairpins; i++) pieces.push(line(legM, speedMps), { kind: "turn", angleDeg: i % 2 === 0 ? angleDeg : -angleDeg });
  pieces.push(line(legM, speedMps));
  return pieces;
}

/** Stop-and-go: `blocks` × (run `blockM`, stand `stopMs` at a traffic light). */
export function stopAndGo(blockM: number, blocks: number, stopMs: number, speedMps = 3): PathPiece[] {
  const pieces: PathPiece[] = [];
  for (let i = 0; i < blocks; i++) pieces.push(line(blockM, speedMps), { kind: "stand", durationMs: stopMs });
  pieces.push(line(blockM, speedMps));
  return pieces;
}

export function measureDistance(pieces: PathPiece[], noise: Noise, seed: number): number {
  const samples = noise.sigmaM > 0 ? addNoise(samplePath(pieces), { sigmaM: noise.sigmaM, rho: noise.rho, seed }) : samplePath(pieces);
  return replay(simpleRun(toFixes(samples, { accuracy: noise.accuracy })), testRunConfig()).summary.distanceM;
}

export interface BenchRow {
  scenario: string;
  noise: string;
  trueM: number;
  /** Signed relative errors, one per seed (one value for clean data). */
  errors: number[];
  meanError: number;
  worstError: number;
  /** Mean counted distance (m), for the scenarios measured in metres (standing still). */
  meanM: number;
  worstM: number;
}

export function benchRow(scenario: string, pieces: PathPiece[], noise: Noise, seeds: readonly number[] = BENCH_SEEDS): BenchRow {
  const trueM = pathLength(pieces);
  const list = noise.sigmaM > 0 ? seeds : [1];
  const distances = list.map((seed) => measureDistance(pieces, noise, seed));
  const errors = trueM > 0 ? distances.map((d) => (d - trueM) / trueM) : distances.map(() => 0);
  const worst = errors.reduce((w, e) => (Math.abs(e) > Math.abs(w) ? e : w), 0);
  return {
    scenario,
    noise: noise.label,
    trueM,
    errors,
    meanError: errors.reduce((s, e) => s + e, 0) / errors.length,
    worstError: worst,
    meanM: distances.reduce((s, d) => s + d, 0) / distances.length,
    worstM: Math.max(...distances),
  };
}

const pct = (value: number) => `${value >= 0 ? "+" : ""}${(value * 100).toFixed(2)} %`;

export function formatBench(rows: BenchRow[]): string {
  const header = "| Scenario | Noise | True (m) | Mean error | Worst error | Mean counted (m) |";
  const lines = rows.map(
    (row) =>
      `| ${row.scenario} | ${row.noise} | ${row.trueM.toFixed(0)} | ${pct(row.meanError)} | ${pct(row.worstError)} | ${row.meanM.toFixed(1)} |`,
  );
  return [header, "|---|---|---|---|---|---|", ...lines].join("\n");
}

const STRAIGHT = [line(2000, 3)];
const TRACK = [...trackLoop(3.5), ...trackLoop(3.5), ...trackLoop(3.5), ...trackLoop(3.5), ...trackLoop(3.5)];
const GRID_100 = cityGrid(100, 20);
const GRID_50 = cityGrid(50, 40);
const GRID_100_ROUNDED = roundedGrid(100, 20, 4);
const SWITCHBACKS = switchbacks(30, 30);
const SLOW_WALK = [line(240, 0.8)];
const STOP_AND_GO = stopAndGo(200, 6, 40_000);
const STANDING: PathPiece[] = [{ kind: "stand", durationMs: 600_000 }];
const SPRINT = [line(400, 8)];

export const BENCH_CASES: Array<[string, PathPiece[], Noise[]]> = [
  ["straight 2 km, 3 m/s", STRAIGHT, [CLEAN, WHITE3, AR3, AR5]],
  ["400 m track × 5, 3.5 m/s", TRACK, [CLEAN, WHITE3, AR3, AR5]],
  ["city grid, 100 m blocks", GRID_100, [CLEAN, WHITE3, AR3, AR5]],
  ["city grid, 50 m blocks", GRID_50, [CLEAN, WHITE3, AR3, AR5]],
  ["city grid, 100 m blocks, 4 m corner radius", GRID_100_ROUNDED, [CLEAN, WHITE3, AR3, AR5]],
  ["switchbacks, 160° every 30 m, 1.5 m/s", SWITCHBACKS, [CLEAN, WHITE3, AR3]],
  ["slow walk 0.8 m/s, 5 min", SLOW_WALK, [CLEAN, WHITE3, AR3]],
  ["stop-and-go, 6 × 40 s lights", STOP_AND_GO, [CLEAN, WHITE3, AR3, AR5]],
  ["sprint 400 m, 8 m/s", SPRINT, [CLEAN, WHITE3, AR3]],
];

describe("distance benchmark", () => {
  const rows: BenchRow[] = [];
  for (const [scenario, pieces, noises] of BENCH_CASES) for (const noise of noises) rows.push(benchRow(scenario, pieces, noise));
  const standing = [WHITE3, AR3, AR5].map((noise) => benchRow("standing 10 min", STANDING, noise));

  it("prints the table", () => {
    const out = process.env.BENCH_OUT;
    if (out) {
      const standingLines = standing.map((row) => `| standing 10 min | ${row.noise} | mean ${row.meanM.toFixed(1)} m | worst ${row.worstM.toFixed(1)} m |`);
      writeFileSync(out, `${formatBench(rows)}\n${standingLines.join("\n")}\n`);
    }
    expect(rows.length).toBeGreaterThan(0);
  });
});
