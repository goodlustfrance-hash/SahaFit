/**
 * Validation and normalization of one GPS fix, independent of the run state.
 *
 * - invalid: non finite or out of range coordinates, exactly (0, 0) (a classic "no fix" value), negative or non
 *   finite accuracy (null is allowed: "not reported"), non finite timestamp or reception time.
 * - time: the device timestamp shifted by the device clock offset (see createClockOffsetEstimator), unless it is
 *   still more than futureToleranceMs after the reception time: then the reception time is used.
 * - stale: received more than staleFixMs after its own (shifted) time: a cached position.
 * Optional values that are not finite (or negative for accuracies and speed) become null; 0 stays 0.
 * The raw accuracy is kept as reported; effectiveAccuracy() gives the value used by the filter and the thresholds.
 */
import type { RawFix, RunFixRecord } from "../types";
import type { EngineConfig } from "../config";

/** Offsets smaller than this are ordinary delivery delays: the device timestamps are kept as they are. */
const CLOCK_OFFSET_THRESHOLD_MS = 2_000;
const CLOCK_OFFSET_WINDOW = 10;
/** Reception delays within this range of each other describe the same device offset (delivery jitter). */
const CLOCK_OFFSET_CONFIRM_MS = 1_000;
/** A device offset is adopted only when this many recent fixes agree on it (fewer at the very beginning). */
const CLOCK_OFFSET_CONFIRMATIONS = 3;

/**
 * No GPS fix is better than this (m). A reported accuracy below it (0 from mock providers, emulators, some external
 * receivers) is not trusted: the filter and the distance thresholds use this floor instead.
 */
export const ACCURACY_FLOOR_M = 3;

/** Accuracy used by the filter and the thresholds: the default when not reported, never below ACCURACY_FLOOR_M. */
export function effectiveAccuracy(accuracy: number | null | undefined, config: Pick<EngineConfig, "defaultAccuracyM">): number {
  if (typeof accuracy !== "number" || !Number.isFinite(accuracy) || accuracy < 0) return Math.max(config.defaultAccuracyM, ACCURACY_FLOOR_M);
  return Math.max(accuracy, ACCURACY_FLOOR_M);
}

/**
 * Some devices stamp positions with a clock that is off by a constant amount (GPS time vs system time, wrong
 * time zone handling...). Without a correction, every fix of such a device would look cached (stale) or would be
 * placed before the start of the run. The offset is the smallest reception delay (receivedAt − timestamp) among the
 * last fixes that is CONFIRMED by several of them (within CLOCK_OFFSET_CONFIRM_MS): a constant device offset shows
 * in every fix, a cached position only makes its own delay large, and a single fix stamped in the future (a very
 * negative delay) is an outlier that no other fix confirms. Without a confirmed value the offset is 0.
 * Feed it with valid fixes only. Pure and deterministic, so the replay finds the same offsets.
 */
export function createClockOffsetEstimator(windowSize = CLOCK_OFFSET_WINDOW, thresholdMs = CLOCK_OFFSET_THRESHOLD_MS) {
  let lags: number[] = [];

  const estimate = (): number => {
    const sorted = [...lags].sort((a, b) => a - b);
    const needed = Math.min(CLOCK_OFFSET_CONFIRMATIONS, sorted.length);
    for (let i = 0; i < sorted.length; i++) {
      let count = 0;
      for (let j = i; j < sorted.length && sorted[j] - sorted[i] <= CLOCK_OFFSET_CONFIRM_MS; j++) count++;
      if (count >= needed) return sorted[i];
    }
    return 0;
  };

  return {
    /** Observes one fix and returns the offset to add to its device timestamp. */
    observe(timestamp: number, receivedAt: number): number {
      if (!Number.isFinite(timestamp) || !Number.isFinite(receivedAt)) return 0;
      lags.push(receivedAt - timestamp);
      if (lags.length > windowSize) lags.shift();
      const offset = estimate();
      return Math.abs(offset) > thresholdMs ? offset : 0;
    },
    /** Forgets the observed delays (the system clock changed: delays measured before are not comparable). */
    reset() {
      lags = [];
    },
  };
}

export interface CheckedFix {
  seq: number;
  /** Normalized device time (before any engine clock correction). */
  t: number;
  /** The fix with its optional values sanitized. */
  raw: RawFix;
}

export type FixCheck = { kind: "ok"; fix: CheckedFix } | { kind: "invalid" } | { kind: "stale" };

const finiteOrNull = (value: number | null | undefined) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const nonNegativeOrNull = (value: number | null | undefined) => {
  const finite = finiteOrNull(value);
  return finite !== null && finite >= 0 ? finite : null;
};

/** Static validity of a fix (coordinates, accuracy, times), before any time normalization. */
export function isValidFix(record: RunFixRecord): boolean {
  const { timestamp, receivedAt, lat, lon, accuracy } = record;
  if (!Number.isFinite(timestamp) || !Number.isFinite(receivedAt)) return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return false;
  if (lat === 0 && lon === 0) return false;
  if (accuracy !== null && accuracy !== undefined && (!Number.isFinite(accuracy) || accuracy < 0)) return false;
  return true;
}

export function checkFix(record: RunFixRecord, config: EngineConfig, deviceClockOffsetMs = 0): FixCheck {
  if (!isValidFix(record)) return { kind: "invalid" };
  const { timestamp, receivedAt, lat, lon, accuracy } = record;

  const shifted = timestamp + deviceClockOffsetMs;
  const t = shifted > receivedAt + config.futureToleranceMs ? receivedAt : shifted;
  if (receivedAt - t > config.staleFixMs) return { kind: "stale" };

  return {
    kind: "ok",
    fix: {
      seq: record.seq,
      t,
      raw: {
        timestamp,
        receivedAt,
        lat,
        lon,
        accuracy: accuracy ?? null,
        altitude: finiteOrNull(record.altitude),
        altitudeAccuracy: nonNegativeOrNull(record.altitudeAccuracy),
        speed: nonNegativeOrNull(record.speed),
        heading: finiteOrNull(record.heading),
      },
    },
  };
}
