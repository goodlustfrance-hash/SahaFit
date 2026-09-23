/**
 * Counted distance of one segment: Kalman smoothing + anchor hysteresis on the smoothed track.
 *
 * - Each accepted fix goes through a constant-velocity Kalman filter (kalman.ts) in a local plane centred on the
 *   segment start, re-centred every kilometre so that the projection stays exact.
 * - Anchor hysteresis: the counted distance only grows by whole chords. When the smoothed position is at least
 *   `threshold = clamp(accuracy × anchorAccuracyFactor, anchorMinM, anchorMaxM)` from the last committed point, the
 *   chord (haversine) is added and the committed point moves there. Slow movement is never lost (the displacement
 *   accumulates until it crosses the threshold); jitter smaller than the threshold is never counted.
 * - A chord must also have been covered at MIN_CHORD_SPEED_MPS or more since the previous commit (the elapsed time is
 *   capped at CHORD_SPEED_WINDOW_MS). After a long stop, a slow drift of the GPS position is therefore not counted,
 *   while the real departure is: its chord keeps growing until it passes the test, nothing is dropped.
 * - flush() (segment close, manual lap) commits the displacement not yet counted if it is at least anchorMinM.
 * - Points inside a committed chord get the projection of their smoothed position on the chord as distance, so the
 *   cumulative distance of every TrackPoint is exact to within the smoothing (laps and best efforts interpolate
 *   between points). Points after the last committed one carry the counted total until the next commit updates them.
 *
 * Why chords of several metres: GPS noise adds a positive bias to any path length, of the order of
 * (lateral noise)² / (2 × chord). With 1 Hz fixes and a few metres of noise, 3 m chords overestimate a run by 10 % or
 * more; chords of 4 × accuracy (20 m at 5 m, capped at 30 m) bring the bias to 1-2 %, cut less than 1 % of a 400 m
 * track bend and about 0.3 × chord at a sharp corner (see track-engine-noise.test.ts and the comment in config.ts).
 */
import { createKalmanFilter } from "../kalman";
import { fromLocal, haversineM, localScaleX, toLocal } from "../geo";

import type { TrackPoint } from "../types";
import type { LatLon } from "../geo";
import type { EngineConfig } from "../config";

/** Minimum average speed of a chord since the previous commit (m/s). Slower displacements are GPS drift. */
export const MIN_CHORD_SPEED_MPS = 0.3;
/** The time used by the chord speed test is capped (a long stop must not delay the next commit for ever). */
export const CHORD_SPEED_WINDOW_MS = 120_000;
/** The local plane of the filter is re-centred when the smoothed position is this far from its origin. */
const REORIGIN_DISTANCE_M = 1_000;

export interface Commit {
  segment: number;
  /** Time of the previous committed point (start of the chord). */
  fromT: number;
  /** Time of the new committed point. */
  t: number;
  chordM: number;
}

export interface OdometerStep {
  commit: Commit | null;
  /** Counted distance plus the straight displacement not committed yet (continuous, for the current pace). */
  progressM: number;
}

export interface SegmentOdometer {
  /** Adds the next accepted point of the segment. Fills sLat, sLon and distanceM (of it and of earlier points). */
  add(point: TrackPoint): OdometerStep;
  /** Commits the displacement not counted yet if it is at least anchorMinM. */
  flush(): Commit | null;
  /** Counted distance of the whole run (the segment starts at the counted total of the previous ones). */
  totalM(): number;
  /** Time of the last committed point (the segment start when nothing was committed yet). */
  lastCommitT(): number;
}

export function anchorThreshold(accuracy: number | null, config: EngineConfig): number {
  const value = (accuracy ?? config.defaultAccuracyM) * config.anchorAccuracyFactor;
  return Math.min(config.anchorMaxM, Math.max(config.anchorMinM, value));
}

/** Starts a segment at `first` (its anchor): the filter is reset there and nothing is counted before it. */
export function createSegmentOdometer(config: EngineConfig, first: TrackPoint, baseDistanceM: number): SegmentOdometer {
  const filter = createKalmanFilter({ accelerationNoise: config.kalmanAccelerationNoise, defaultAccuracyM: config.defaultAccuracyM });
  let origin: LatLon = { lat: first.lat, lon: first.lon };
  filter.reset(0, 0, first.t, first.accuracy);
  first.sLat = first.lat;
  first.sLon = first.lon;
  first.distanceM = baseDistanceM;

  let total = baseDistanceM;
  let committed = { lat: first.lat, lon: first.lon, t: first.t };
  let pending: TrackPoint[] = [];
  let last: TrackPoint = first;

  const commitTo = (point: TrackPoint, chord: number): Commit => {
    // Distance of the points inside the chord: projection of their smoothed position on the chord
    const end = toLocal(committed, point.sLat, point.sLon);
    const length = Math.hypot(end.x, end.y);
    let floor = total;
    for (const p of pending) {
      let along = chord;
      if (p !== point && length > 0) {
        const v = toLocal(committed, p.sLat, p.sLon);
        along = Math.min(chord, Math.max(0, ((v.x * end.x + v.y * end.y) / length) * (chord / length)));
      }
      floor = Math.max(floor, total + along);
      p.distanceM = floor;
    }
    const commit: Commit = { segment: point.segment, fromT: committed.t, t: point.t, chordM: chord };
    total += chord;
    point.distanceM = total;
    committed = { lat: point.sLat, lon: point.sLon, t: point.t };
    pending = [];
    return commit;
  };

  return {
    add(point) {
      const measured = toLocal(origin, point.lat, point.lon);
      const estimate = filter.update(measured.x, measured.y, point.t, point.accuracy);
      const smoothed = fromLocal(origin, estimate.x, estimate.y);
      point.sLat = smoothed.lat;
      point.sLon = smoothed.lon;
      if (Math.hypot(estimate.x, estimate.y) > REORIGIN_DISTANCE_M) {
        filter.shiftOrigin(estimate.x, estimate.y, localScaleX(origin, smoothed));
        origin = smoothed;
      }
      last = point;
      pending.push(point);

      const chord = haversineM(committed.lat, committed.lon, point.sLat, point.sLon);
      const elapsedS = Math.min(Math.max(point.t - committed.t, 0), CHORD_SPEED_WINDOW_MS) / 1000;
      if (chord >= anchorThreshold(point.accuracy, config) && chord >= MIN_CHORD_SPEED_MPS * elapsedS) {
        const commit = commitTo(point, chord);
        return { commit, progressM: total };
      }
      point.distanceM = total;
      return { commit: null, progressM: total + chord };
    },
    flush() {
      if (pending.length === 0) return null;
      const chord = haversineM(committed.lat, committed.lon, last.sLat, last.sLon);
      if (chord < config.anchorMinM) return null;
      return commitTo(last, chord);
    },
    totalM: () => total,
    lastCommitT: () => committed.t,
  };
}
