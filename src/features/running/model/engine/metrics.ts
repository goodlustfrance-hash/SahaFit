/**
 * Pure helpers used to build a RunSummary: elevation, steps, medians and interval unions.
 * They never return NaN, Infinity or negative values.
 */
import type { ElevationSummary, StepSummary, TrackPoint } from "../types";
import type { EngineConfig } from "../config";
import type { StepTotals } from "./steps";

/** Minimum number of usable altitudes for an elevation estimate. */
const MIN_ALTITUDE_POINTS = 20;
/** Minimum share of the observed time covered by usable altitudes. */
const MIN_ALTITUDE_COVERAGE = 0.5;

/** Inserts `value` into an ascending array (binary search). */
export function insertSorted(sorted: number[], value: number): void {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= value) lo = mid + 1;
    else hi = mid;
  }
  sorted.splice(lo, 0, value);
}

export function medianOfSorted(sorted: readonly number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Total length of the union of intervals (overlaps counted once, empty or reversed intervals ignored). */
export function unionLength(intervals: ReadonlyArray<readonly [number, number]>): number {
  const valid = intervals.filter(([from, to]) => Number.isFinite(from) && Number.isFinite(to) && to > from).map(([from, to]) => [from, to]);
  valid.sort((a, b) => a[0] - b[0]);
  let total = 0;
  let currentFrom = Number.NEGATIVE_INFINITY;
  let currentTo = Number.NEGATIVE_INFINITY;
  for (const [from, to] of valid) {
    if (from > currentTo) {
      if (currentTo > currentFrom) total += currentTo - currentFrom;
      currentFrom = from;
      currentTo = to;
    } else if (to > currentTo) {
      currentTo = to;
    }
  }
  if (currentTo > currentFrom) total += currentTo - currentFrom;
  return total;
}

/**
 * Gain and loss from the altitudes of accepted points whose vertical accuracy is known and good enough
 * (`altitudes[i]` is null otherwise). A change is counted only once it reaches elevationThresholdM from the last
 * counted altitude (hysteresis against noise), and never across segments.
 */
export function elevationFromTrack(
  track: readonly TrackPoint[],
  altitudes: ReadonlyArray<number | null>,
  observedMs: number,
  config: EngineConfig,
): ElevationSummary {
  let usable = 0;
  let coveredMs = 0;
  let gain = 0;
  let loss = 0;
  let reference: number | null = null;
  let segment = -1;
  for (let i = 0; i < track.length; i++) {
    const altitude = altitudes[i];
    if (track[i].segment !== segment) {
      segment = track[i].segment;
      reference = null;
    }
    if (altitude === null) continue;
    usable++;
    const previous = i > 0 ? altitudes[i - 1] : null;
    if (previous !== null && track[i - 1].segment === segment) coveredMs += Math.max(0, track[i].activeMs - track[i - 1].activeMs);
    if (reference === null) {
      reference = altitude;
    } else if (altitude - reference >= config.elevationThresholdM) {
      gain += altitude - reference;
      reference = altitude;
    } else if (reference - altitude >= config.elevationThresholdM) {
      loss += reference - altitude;
      reference = altitude;
    }
  }
  if (usable < MIN_ALTITUDE_POINTS || !(observedMs > 0) || coveredMs < MIN_ALTITUDE_COVERAGE * observedMs) {
    return { status: "unavailable", gainM: null, lossM: null };
  }
  return { status: "estimated", gainM: gain, lossM: loss };
}

export interface StepInput {
  totals: StepTotals;
  activeMs: number;
  /** GPS distance and the observed time that produced it, when the run has GPS distance. */
  gps: { distanceM: number; observedMs: number } | null;
  stepLengthM: number | null;
}

/** One source per run: measured samples first, then an estimate from the GPS distance and a calibrated step. */
export function stepSummary({ totals, activeMs, gps, stepLengthM }: StepInput): StepSummary {
  const coverageOf = (coveredMs: number) => (activeMs > 0 ? Math.min(1, Math.max(0, coveredMs / activeMs)) : 0);
  if (totals.source === "native" || totals.source === "motion") {
    const minutes = totals.coveredMs / 60_000;
    return {
      source: totals.source,
      status: totals.source === "native" ? "measured" : "estimated",
      count: totals.count,
      cadenceSpm: minutes >= 1 ? totals.coveredSteps / minutes : null,
      coverage: coverageOf(totals.coveredMs),
    };
  }
  if (gps && gps.distanceM > 0 && stepLengthM !== null) {
    const count = gps.distanceM / stepLengthM;
    const minutes = gps.observedMs / 60_000;
    return {
      source: "distance_estimate",
      status: "estimated",
      count,
      cadenceSpm: minutes >= 1 ? count / minutes : null,
      coverage: coverageOf(gps.observedMs),
    };
  }
  return { source: "none", status: "unavailable", count: null, cadenceSpm: null, coverage: 0 };
}
