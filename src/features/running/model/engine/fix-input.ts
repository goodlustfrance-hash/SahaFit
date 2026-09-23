/**
 * Validation and normalization of one GPS fix, independent of the run state.
 *
 * - invalid: non finite or out of range coordinates, exactly (0, 0) (a classic "no fix" value), negative or non
 *   finite accuracy (null is allowed: "not reported"), non finite timestamp or reception time.
 * - time: the device timestamp shifted by the device clock offset (see createClockOffsetEstimator), unless it is
 *   still more than futureToleranceMs after the reception time: then the reception time is used.
 * - stale: received more than staleFixMs after its own (shifted) time: a cached position.
 * Optional values that are not finite (or negative for accuracies and speed) become null; 0 stays 0.
 */
import type { RawFix, RunFixRecord } from "../types";
import type { EngineConfig } from "../config";

/** Offsets smaller than this are ordinary delivery delays: the device timestamps are kept as they are. */
const CLOCK_OFFSET_THRESHOLD_MS = 2_000;
const CLOCK_OFFSET_WINDOW = 10;

/**
 * Some devices stamp positions with a clock that is off by a constant amount (GPS time vs system time, wrong
 * time zone handling...). Without a correction, every fix of such a device would look cached (stale) or would be
 * placed before the start of the run. The offset is the smallest reception delay (receivedAt − timestamp) among the
 * last fixes: a constant device offset shows in every fix, while a cached position only makes its own delay large.
 * Pure and deterministic, so the replay finds the same offsets.
 */
export function createClockOffsetEstimator(windowSize = CLOCK_OFFSET_WINDOW, thresholdMs = CLOCK_OFFSET_THRESHOLD_MS) {
  const lags: number[] = [];
  return {
    /** Observes one fix and returns the offset to add to its device timestamp. */
    observe(timestamp: number, receivedAt: number): number {
      if (!Number.isFinite(timestamp) || !Number.isFinite(receivedAt)) return 0;
      lags.push(receivedAt - timestamp);
      if (lags.length > windowSize) lags.shift();
      const minLag = Math.min(...lags);
      return Math.abs(minLag) > thresholdMs ? minLag : 0;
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

export function checkFix(record: RunFixRecord, config: EngineConfig, deviceClockOffsetMs = 0): FixCheck {
  const { timestamp, receivedAt, lat, lon, accuracy } = record;
  if (!Number.isFinite(timestamp) || !Number.isFinite(receivedAt)) return { kind: "invalid" };
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return { kind: "invalid" };
  if (lat === 0 && lon === 0) return { kind: "invalid" };
  if (accuracy !== null && accuracy !== undefined && (!Number.isFinite(accuracy) || accuracy < 0)) return { kind: "invalid" };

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
