/**
 * Counted distance of one segment: Kalman smoothing, then an online line simplification of the smoothed track.
 *
 * Why not add the distance between consecutive points: GPS noise adds a positive bias to any path length, of the
 * order of (lateral noise)² / (2 × chord). With 1 Hz fixes and a few metres of noise, 3 m steps overestimate a run by
 * 10 % or more. Long chords remove that bias, but a straight chord cuts every corner it spans. So the chords follow
 * the shape of the track instead of having a fixed length:
 *
 * - Each accepted fix goes through a constant-velocity Kalman filter (kalman.ts) in a local plane centred on the
 *   segment start (re-centred every kilometre). Accuracies are floored at 3 m and a missing one is defaultAccuracyM.
 *   The points not committed yet are smoothed again backwards (RTS): the forward filter lags in every turn.
 * - The smoothed points since the last committed point C are pending. For the newest point P, the pending point K
 *   farthest from the straight line C→P is found (perpendicular deviation). When that deviation exceeds the split
 *   tolerance τ, the path turned: the chord C→K is committed (K is the corner) and the search starts again from K.
 *   Corners are therefore kept, whatever the chord length, while noise smaller than τ never splits a straight line.
 * - When C→P reaches max(STRAIGHT_CHORD_M, 3 × minimum chord) without any turn, the part that is certainly straight
 *   is committed: up to the last point still two minimum chords away from P, so that a corner near P can still be
 *   found at its exact place later.
 * - A split or a straight commit also needs its chord to be at least the minimum chord (standing jitter never forms
 *   such a chord) and to have been covered at MIN_CHORD_SPEED_MPS or more since C (elapsed time capped at
 *   CHORD_SPEED_WINDOW_MS): the slow drift of a still phone is never counted, while a real departure keeps growing
 *   until it passes.
 * - Gentle curves: a committed chord gets the length of the arc through its intermediate points, estimated from a
 *   least-squares parabola (sagitta h, length ≈ chord + 8h²/(3 × chord)), only when the curvature is significant
 *   compared with the scatter of the points around it. A track bend is then measured as an arc instead of a polygon.
 * - Progress not committed yet: the pending path up to the last point that passes the drift guard ("valid" point).
 *   It is the live distance (goals, intervals, average pace during the run) and what flush() commits when the segment
 *   closes (pause, gap, finish...). Standing drift after the last movement is never flushed.
 * - The anchor of the segment is its first point, smoothed with the following ones until the first commit. While
 *   nothing has been committed yet, a fix at least twice as accurate as the anchor (and 10 m better) restarts the
 *   segment there: a coarse first fix (cold start, network position) is never counted as distance.
 * - Points inside a committed chord get the projection of their smoothed position on the chord as distance, made
 *   non-decreasing by an isotonic fit (a standing cluster gets one value), so that laps and best efforts can
 *   interpolate between points. Pending points carry the counted total until their chord is committed.
 *
 * Thresholds (a = effective accuracy, averaged over the pending points): τ = clamp(1.5 a, 4, 15) m, minimum chord =
 * clamp(3.5 a, 10, 30) m, straight chord 50 m. Measured on the synthetic benchmark (track-engine-distance-benchmark.test.ts).
 */
import { createKalmanFilter, rtsSmooth, shiftState } from "../kalman";
import { fromLocal, haversineM, localScaleX, toLocal } from "../geo";
import { effectiveAccuracy } from "./fix-input";

import type { TrackPoint } from "../types";
import type { KalmanState } from "../kalman";
import type { LatLon } from "../geo";
import type { EngineConfig } from "../config";

/** Minimum average speed of a chord since the previous commit (m/s). Slower displacements are GPS drift. */
export const MIN_CHORD_SPEED_MPS = 0.3;
/** Pending progress shorter than a chord counts only if covered at this speed or more (m/s). */
export const SHORT_MOVE_SPEED_MPS = 1;
/** The time used by the chord speed test is capped (a long stop must not delay the next commit for ever). */
export const CHORD_SPEED_WINDOW_MS = 120_000;
/** Split tolerance τ = clamp(SPLIT_TOLERANCE_FACTOR × accuracy, min, max): a deviation above it is a turn. */
export const SPLIT_TOLERANCE_FACTOR = 2;
export const SPLIT_TOLERANCE_MIN_M = 4;
export const SPLIT_TOLERANCE_MAX_M = 20;
/** Minimum chord = clamp(MIN_CHORD_FACTOR × accuracy, min, max). */
export const MIN_CHORD_FACTOR = 3.5;
export const MIN_CHORD_MIN_M = 10;
export const MIN_CHORD_MAX_M = 30;
/** A straight run is committed by pieces of about this length (long pieces: the noise bias shrinks as 1/length²). */
export const STRAIGHT_CHORD_M = 40;
/** The plane of the filter is re-centred when the smoothed position is this far from its origin. */
const REORIGIN_DISTANCE_M = 1_000;
/**
 * While nothing is committed, a fix this many times more accurate than the anchor (and better by at least
 * ANCHOR_RESTART_MIN_GAIN_M) restarts the segment there.
 */
const ANCHOR_RESTART_RATIO = 2;
const ANCHOR_RESTART_MIN_GAIN_M = 10;
/** Arc correction: the sagitta must exceed this many standard errors of its estimate. */
const ARC_SIGNIFICANCE = 3;
/** Share of the accuracy that a sagitta can owe to the drift of the smoothed position (not counted as arc). */
const ARC_NOISE_FACTOR = 0.2;
/** Smoothed points are strongly correlated: the naive standard error of the sagitta is inflated by this factor. */
const ARC_ERROR_INFLATION = 3;
/** The corner is searched this many points around the farthest point. */
const TURN_SEARCH = 4;
/** A corner needs at least this many measured points on each leg. */
const CORNER_LEG_POINTS = 3;
/** A sharp corner is placed once this many points of its next leg are measured (the leg direction is then known). */
const CORNER_FIT_POINTS = 8;
/** A turn of at least this angle between its legs is a corner (placed on the measurements), below it a bend. */
const SHARP_TURN_DEG = 70;
/** Above this angle between its legs a turn is a hairpin. */
const HAIRPIN_DEG = 120;
/** Beyond this many pending points (a very long stop), the older ones are thinned out to bound the work per fix. */
const MAX_PENDING = 1_200;

export interface Commit {
  segment: number;
  /** Time of the previous committed point (start of the chord). */
  fromT: number;
  /** Time of the new committed point. */
  t: number;
  /** Seq of the track point the chord ends on. */
  endSeq: number;
  /** Counted length of the chord (arc length when the chord spans a significant curve). */
  chordM: number;
}

export interface OdometerStep {
  /** Chords committed by this point, in order (usually none or one). */
  commits: Commit[];
  /** Counted distance plus the pending progress (continuous, for the live values). */
  progressM: number;
}

export interface SegmentOdometer {
  /** Adds the next accepted point of the segment. Fills sLat, sLon and distanceM (of it and of earlier points). */
  add(point: TrackPoint): OdometerStep;
  /** Commits the pending progress (never the drift after the last movement). Closes the segment. */
  flush(): Commit[];
  /** Counted distance of the whole run (the segment starts at the counted total of the previous ones). */
  totalM(): number;
  /** Pending progress: distance run since the last committed point, up to the last point passing the drift guard. */
  pendingM(): number;
  /** Time of the last committed point (the segment start when nothing was committed yet). */
  lastCommitT(): number;
}

interface Node {
  /** Track points represented by this node (more than one after thinning). The first one carries the position. */
  points: TrackPoint[];
  t: number;
  /** Posterior state of the forward filter after this point. */
  state: KalmanState;
  /** Smoothed position (RTS over the pending window), plane coordinates. */
  x: number;
  y: number;
  /** Measured position, plane coordinates. */
  rx: number;
  ry: number;
  accuracy: number;
}

interface Anchor {
  t: number;
  x: number;
  y: number;
}

export interface OdometerThresholds {
  toleranceM: number;
  minChordM: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function odometerThresholds(accuracy: number): OdometerThresholds {
  return {
    toleranceM: clamp(accuracy * SPLIT_TOLERANCE_FACTOR, SPLIT_TOLERANCE_MIN_M, SPLIT_TOLERANCE_MAX_M),
    minChordM: clamp(accuracy * MIN_CHORD_FACTOR, MIN_CHORD_MIN_M, MIN_CHORD_MAX_M),
  };
}

/** Non-decreasing least-squares fit of a sequence (pool adjacent violators). */
export function isotonic(values: readonly number[]): number[] {
  const means: number[] = [];
  const sizes: number[] = [];
  for (const value of values) {
    means.push(value);
    sizes.push(1);
    while (means.length > 1 && means[means.length - 2] > means[means.length - 1]) {
      const size = sizes[sizes.length - 2] + sizes[sizes.length - 1];
      const mean = (means[means.length - 2] * sizes[sizes.length - 2] + means[means.length - 1] * sizes[sizes.length - 1]) / size;
      means.splice(means.length - 2, 2, mean);
      sizes.splice(sizes.length - 2, 2, size);
    }
  }
  const result: number[] = [];
  means.forEach((mean, index) => {
    for (let k = 0; k < sizes[index]; k++) result.push(mean);
  });
  return result;
}

interface PlanePoint {
  x: number;
  y: number;
}

interface FittedLine {
  /** A point of the line (centroid of the points). */
  cx: number;
  cy: number;
  /** Unit direction, oriented from the first point to the last. */
  dx: number;
  dy: number;
  /** Extent of the points along the line. */
  length: number;
}

/** Least-squares line (principal axis) through points in order; null when fewer than 2 or degenerate. */
export function fitLine(points: readonly PlanePoint[]): FittedLine | null {
  if (points.length < 2) return null;
  const n = points.length;
  const cx = points.reduce((sum, p) => sum + p.x, 0) / n;
  const cy = points.reduce((sum, p) => sum + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of points) {
    sxx += (p.x - cx) ** 2;
    sxy += (p.x - cx) * (p.y - cy);
    syy += (p.y - cy) ** 2;
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  let dx = Math.cos(angle);
  let dy = Math.sin(angle);
  const first = points[0];
  const last = points[n - 1];
  if ((last.x - first.x) * dx + (last.y - first.y) * dy < 0) {
    dx = -dx;
    dy = -dy;
  }
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const p of points) {
    const along = (p.x - cx) * dx + (p.y - cy) * dy;
    min = Math.min(min, along);
    max = Math.max(max, along);
  }
  const length = max - min;
  return length > 0 ? { cx, cy, dx, dy, length } : null;
}

/**
 * Length of the path from `from` to `to` through `between` (plane coordinates): the chord, plus the arc correction
 * when the points show a significant curvature.
 */
export function arcLength(from: PlanePoint, to: PlanePoint, between: readonly PlanePoint[], chordM: number, noiseM = 0): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length2 = dx * dx + dy * dy;
  if (!(chordM > 0) || length2 <= 0 || between.length < 3) return chordM;
  const length = Math.sqrt(length2);
  let sgy = 0;
  let sgg = 0;
  const samples: Array<[number, number]> = [];
  for (const p of between) {
    const u = ((p.x - from.x) * dx + (p.y - from.y) * dy) / length2;
    if (!(u > 0 && u < 1)) continue;
    const y = ((p.y - from.y) * dx - (p.x - from.x) * dy) / length;
    const g = 4 * u * (1 - u);
    samples.push([g, y]);
    sgy += g * y;
    sgg += g * g;
  }
  if (samples.length < 3 || sgg <= 0) return chordM;
  const h = sgy / sgg;
  let rss = 0;
  for (const [g, y] of samples) rss += (y - h * g) ** 2;
  const variance = (rss / (samples.length - 1) / sgg) * ARC_ERROR_INFLATION * ARC_ERROR_INFLATION;
  if (h * h <= ARC_SIGNIFICANCE * ARC_SIGNIFICANCE * variance) return chordM;
  // Second-order arc length of a parabola of sagitta h over the chord; a half circle is the limit (π/2 × chord).
  // The part of the sagitta that the drift of the position can explain (noiseM) is not counted.
  const excess = Math.max(0, h * h - noiseM * noiseM);
  return Math.min(chordM + (8 * excess) / (3 * chordM), (Math.PI / 2) * chordM);
}

/** Starts a segment at `first` (its anchor): the filter is reset there and nothing is counted before it. */
export function createSegmentOdometer(config: EngineConfig, first: TrackPoint, baseDistanceM: number): SegmentOdometer {
  const filter = createKalmanFilter({
    accelerationNoise: config.kalmanAccelerationNoise,
    defaultAccuracyM: config.defaultAccuracyM,
    initialSpeedStdMps: config.maxSpeedMps,
  });
  const accuracyOf = (point: TrackPoint) => effectiveAccuracy(point.accuracy, config);

  let origin: LatLon = { lat: first.lat, lon: first.lon };
  let total = baseDistanceM;
  let anchor: Anchor = { t: first.t, x: 0, y: 0 };
  /** Filter state of the first point while nothing is committed (the RTS pass starts there). */
  let anchorState: KalmanState | null = null;
  let anchorAccuracy = accuracyOf(first);
  let nodes: Node[] = [];
  /** Index in `nodes` of the last point that passes the drift guard, -1 when none. */
  let valid = -1;
  let accuracySum = 0;

  const startAt = (point: TrackPoint) => {
    for (const node of nodes) for (const p of node.points) p.distanceM = total;
    origin = { lat: point.lat, lon: point.lon };
    filter.reset(0, 0, point.t, accuracyOf(point));
    anchorState = filter.state();
    point.sLat = point.lat;
    point.sLon = point.lon;
    point.distanceM = total;
    anchor = { t: point.t, x: 0, y: 0 };
    anchorAccuracy = accuracyOf(point);
    nodes = [];
    valid = -1;
    accuracySum = 0;
  };
  startAt(first);

  const latLon = (p: PlanePoint) => fromLocal(origin, p.x, p.y);
  const plane = (a: PlanePoint, b: PlanePoint) => Math.hypot(a.x - b.x, a.y - b.y);

  const fast = (node: Node, chord: number) => {
    const elapsedS = Math.min(Math.max(node.t - anchor.t, 0), CHORD_SPEED_WINDOW_MS) / 1000;
    return chord >= MIN_CHORD_SPEED_MPS * elapsedS;
  };

  /**
   * Drift guard of the pending progress: a displacement counts once it is as long as a chord and covered at
   * MIN_CHORD_SPEED_MPS, or, shorter, once it was covered at SHORT_MOVE_SPEED_MPS (a real departure or the last
   * metres before a stop); the drift of a still phone does neither.
   */
  const qualifies = (node: Node) => {
    const chord = plane(anchor, node);
    if (chord < config.anchorMinM) return false;
    const accuracy = nodes.length > 0 ? accuracySum / nodes.length : anchorAccuracy;
    const { minChordM } = odometerThresholds(accuracy);
    if (chord >= minChordM) return fast(node, chord);
    const elapsedS = Math.max(node.t - anchor.t, 0) / 1000;
    return chord >= accuracy && chord >= SHORT_MOVE_SPEED_MPS * elapsedS;
  };

  const findValid = () => {
    valid = -1;
    nodes.forEach((node, index) => {
      if (qualifies(node)) valid = index;
    });
  };

  /** RTS pass over the pending window (and over the anchor while nothing is committed). */
  const smooth = () => {
    if (nodes.length === 0) return;
    const states = nodes.map((node) => node.state);
    const smoothed = rtsSmooth(anchorState ? [anchorState, ...states] : states, config.kalmanAccelerationNoise);
    const offset = anchorState ? 1 : 0;
    nodes.forEach((node, index) => {
      node.x = smoothed[index + offset].x;
      node.y = smoothed[index + offset].y;
    });
  };

  const thresholds = () => odometerThresholds(nodes.length > 0 ? accuracySum / nodes.length : anchorAccuracy);

  /** Deviation of `node` from the straight line anchor → end (plane). */
  const deviation = (node: PlanePoint, end: PlanePoint) => {
    const dx = end.x - anchor.x;
    const dy = end.y - anchor.y;
    const length = Math.hypot(dx, dy);
    if (length < 1e-6) return Math.hypot(node.x - anchor.x, node.y - anchor.y);
    return Math.abs((node.y - anchor.y) * dx - (node.x - anchor.x) * dy) / length;
  };

  /** Pending node farthest from the line anchor → nodes[end], among nodes[0..end-1]. */
  const farthest = (end: number) => {
    let best = -1;
    let bestDeviation = 0;
    for (let i = 0; i < end; i++) {
      const d = deviation(nodes[i], nodes[end]);
      if (d > bestDeviation) {
        bestDeviation = d;
        best = i;
      }
    }
    return { index: best, deviation: bestDeviation };
  };

  /**
   * The farthest point from C→P is not the corner itself when the two legs have different lengths: the smoothed
   * corner is rounded, and the point of a rounded corner farthest from a tilted chord lies on the side of the longer
   * leg. The corner is the point of the rounding whose tangent is halfway between the two legs: the extreme point
   * across the bisector direction (u1 + u2), searched around the farthest point.
   */
  const refineTurn = (k: number, end: number) => {
    const turn = nodes[k];
    const last = nodes[end];
    const l1 = plane(anchor, turn);
    const l2 = plane(turn, last);
    if (!(l1 > 0) || !(l2 > 0)) return k;
    let mx = (turn.x - anchor.x) / l1 + (last.x - turn.x) / l2;
    let my = (turn.y - anchor.y) / l1 + (last.y - turn.y) / l2;
    const norm = Math.hypot(mx, my);
    if (norm < 1e-6) {
      // Exact reversal: the tangent at the tip is perpendicular to the legs
      mx = -(turn.y - anchor.y) / l1;
      my = (turn.x - anchor.x) / l1;
    } else {
      mx /= norm;
      my /= norm;
    }
    const across = (node: Node) => Math.abs(mx * (node.y - anchor.y) - my * (node.x - anchor.x));
    let best = k;
    let bestAcross = across(turn);
    for (let v = Math.max(0, k - TURN_SEARCH); v <= Math.min(end - 1, k + TURN_SEARCH); v++) {
      const value = across(nodes[v]);
      if (value > bestAcross) {
        bestAcross = value;
        best = v;
      }
    }
    return best;
  };

  /**
   * Position of the turn at nodes[k] (`end`: last pending point); null to wait for more of the next leg.
   * - Gentle turn (less than SHARP_TURN_DEG between the legs: a bend, or the drift of the position): the smoothed
   *   point, the least noisy one (a bend also gets its arc correction).
   * - Hairpin (more than HAIRPIN_DEG): the measured point at the tip. Its legs are nearly parallel and meet anywhere.
   * - Corner: the smoothing rounds it towards its inside (about 3 m at 3 m/s), so it is placed from the measurements:
   *   the two legs are fitted (least squares on the measured points, the closest ones to the turn left out) once
   *   CORNER_FIT_POINTS of the next leg are known. When the legs meet within half a sampling step of a measured point,
   *   the corner is sharp and falls between two fixes: it is placed at their intersection. Otherwise (rounded
   *   corner, or noise) it is placed halfway between the intersection, which overestimates a rounded corner, and the
   *   measured point nearest to it, which cuts the corner by up to half a step: measured on the benchmark, this keeps
   *   both sharp and rounded corners within 1 % on clean data and within 3 % on average with noise.
   */
  const cornerPosition = (k: number, end: number, final: boolean): PlanePoint | null => {
    const node = nodes[k];
    if (k < CORNER_LEG_POINTS + 1 || end - k < CORNER_LEG_POINTS + 1) return node;
    const measuredOf = (v: number) => ({ x: nodes[v].rx, y: nodes[v].ry });
    const leg1 = fitLine(nodes.slice(0, k - 1).map((_, v) => measuredOf(v)));
    const leg2 = fitLine(nodes.slice(k + 2, end + 1).map((_, v) => measuredOf(k + 2 + v)));
    if (!leg1 || !leg2) return node;
    const turn = Math.acos(clamp(leg1.dx * leg2.dx + leg1.dy * leg2.dy, -1, 1));
    if (turn < (SHARP_TURN_DEG * Math.PI) / 180) return node;
    if (turn > (HAIRPIN_DEG * Math.PI) / 180) return measuredOf(k);
    if (!final && end - k - 1 < CORNER_FIT_POINTS) return null;
    const denominator = leg1.dx * leg2.dy - leg1.dy * leg2.dx;
    const s1 = ((leg2.cx - leg1.cx) * leg2.dy - (leg2.cy - leg1.cy) * leg2.dx) / denominator;
    const cross = { x: leg1.cx + s1 * leg1.dx, y: leg1.cy + s1 * leg1.dy };
    let nearest = k;
    for (let v = Math.max(1, k - CORNER_LEG_POINTS + 1); v <= Math.min(end - 1, k + CORNER_LEG_POINTS - 1); v++) {
      if (plane(cross, measuredOf(v)) < plane(cross, measuredOf(nearest))) nearest = v;
    }
    const measured = measuredOf(nearest);
    // Sampling step: speed on the legs × the longest interval around the point
    const speed = (leg1.length + leg2.length) / Math.max((nodes[end].t - nodes[0].t) / 1000, 1e-3);
    const interval = Math.max(nodes[nearest].t - nodes[nearest - 1].t, nodes[nearest + 1].t - nodes[nearest].t) / 1000;
    if (plane(cross, measured) <= (speed * interval) / 2) return cross;
    return { x: (cross.x + measured.x) / 2, y: (cross.y + measured.y) / 2 };
  };

  const setSmoothedPosition = (node: Node) => {
    const position = latLon(node);
    for (const p of node.points) {
      p.sLat = position.lat;
      p.sLon = position.lon;
    }
  };

  /** Commits the chord anchor → nodes[k] (placed at `corner` when given); nodes after k stay pending. */
  const commitTo = (k: number, segment: number, corner: PlanePoint | null = null): Commit => {
    const node = nodes[k];
    const end = corner ? { ...node, x: corner.x, y: corner.y } : node;
    anchorState = null;
    const from = latLon(anchor);
    const to = latLon(end);
    const chord = haversineM(from.lat, from.lon, to.lat, to.lon);
    const inside = nodes.slice(0, k);
    const length = arcLength(anchor, end, inside, chord, ARC_NOISE_FACTOR * (inside.length > 0 ? accuracySum / Math.max(nodes.length, 1) : anchorAccuracy));
    // Distance of the points inside the chord: projection on the chord, made non-decreasing
    const dx = end.x - anchor.x;
    const dy = end.y - anchor.y;
    const plane2 = dx * dx + dy * dy;
    const along = inside.map((node) => {
      if (!(plane2 > 0)) return 0;
      const u = ((node.x - anchor.x) * dx + (node.y - anchor.y) * dy) / plane2;
      return clamp(u, 0, 1) * length;
    });
    const fitted = isotonic(along);
    inside.forEach((node, index) => {
      setSmoothedPosition(node);
      for (const p of node.points) p.distanceM = total + fitted[index];
    });
    setSmoothedPosition(end);
    const commit: Commit = { segment, fromT: anchor.t, t: end.t, endSeq: end.points[0].seq, chordM: length };
    total += length;
    for (const p of end.points) p.distanceM = total;
    anchor = { t: end.t, x: end.x, y: end.y };
    nodes = nodes.slice(k + 1);
    accuracySum = nodes.reduce((sum, node) => sum + node.accuracy, 0);
    for (const node of nodes) for (const p of node.points) p.distanceM = total;
    findValid();
    return commit;
  };

  /** Commits the turns found up to nodes[last]; with `straight`, also the certainly straight part of a long run. */
  const simplify = (last: number, segment: number, tolerance: number, minChord: number, straight: boolean, afterTurn = minChord): Commit[] => {
    const commits: Commit[] = [];
    let end = last;
    while (end >= 1) {
      const { index, deviation: d } = farthest(end);
      // A turn is only placed once enough of the next leg is known: the smoothing of its point is then settled
      if (index >= 0 && d > tolerance && plane(nodes[index], nodes[end]) >= afterTurn) {
        const turn = refineTurn(index, end);
        const chord = plane(anchor, nodes[turn]);
        const corner = chord >= minChord && fast(nodes[turn], chord) ? cornerPosition(turn, end, !straight) : null;
        if (corner) {
          commits.push(commitTo(turn, segment, corner));
          end -= turn + 1;
          continue;
        }
      }
      if (straight && plane(anchor, nodes[end]) >= STRAIGHT_CHORD_M + 2 * minChord) {
        // Last point still two minimum chords before the end: what follows it can still hide a corner
        let q = end - 1;
        while (q >= 0 && plane(nodes[q], nodes[end]) < 2 * minChord) q--;
        if (q >= 0) {
          const chord = plane(anchor, nodes[q]);
          if (chord >= minChord && fast(nodes[q], chord)) {
            commits.push(commitTo(q, segment));
            end -= q + 1;
            continue;
          }
        }
      }
      break;
    }
    return commits;
  };

  const pendingPath = () => {
    if (valid < 0) return 0;
    const { toleranceM } = thresholds();
    const { index, deviation: d } = farthest(valid);
    if (index >= 0 && d > toleranceM / 2) return plane(anchor, nodes[index]) + plane(nodes[index], nodes[valid]);
    return plane(anchor, nodes[valid]);
  };

  /** Provisional distance of the pending points: counted distance plus the progress up to them (non-decreasing). */
  const refreshPending = () => {
    const pending = pendingPath();
    let floor = total;
    nodes.forEach((node, index) => {
      floor = Math.max(floor, total + (index <= valid ? Math.min(plane(anchor, node), pending) : pending));
      for (const p of node.points) p.distanceM = floor;
    });
    return pending;
  };

  const thin = () => {
    // Merge pairs of the older half: they only matter for turns and arcs, not one by one
    const half = nodes.length >> 1;
    const merged: Node[] = [];
    for (let i = 0; i < half; i += 2) {
      const a = nodes[i];
      const b = i + 1 < half ? nodes[i + 1] : undefined;
      merged.push(b ? { ...b, points: [...a.points, ...b.points] } : a);
    }
    nodes = [...merged, ...nodes.slice(half)];
    accuracySum = nodes.reduce((sum, node) => sum + node.accuracy, 0);
    findValid();
  };

  return {
    add(point) {
      const accuracy = accuracyOf(point);
      if (anchorState && accuracy * ANCHOR_RESTART_RATIO <= anchorAccuracy && anchorAccuracy - accuracy >= ANCHOR_RESTART_MIN_GAIN_M) {
        // The anchor was much coarser than this fix: start the segment again here, nothing counted
        startAt(point);
        return { commits: [], progressM: total };
      }
      const measured = toLocal(origin, point.lat, point.lon);
      const estimate = filter.update(measured.x, measured.y, point.t, accuracy);
      const state = filter.state();
      const filtered = fromLocal(origin, estimate.x, estimate.y);
      point.sLat = filtered.lat;
      point.sLon = filtered.lon;
      point.distanceM = total;
      if (!state) return { commits: [], progressM: total };
      nodes.push({ points: [point], t: point.t, state, x: estimate.x, y: estimate.y, rx: measured.x, ry: measured.y, accuracy });
      accuracySum += accuracy;

      if (Math.hypot(estimate.x, estimate.y) > REORIGIN_DISTANCE_M) {
        const scale = localScaleX(origin, filtered);
        const dx = estimate.x;
        const dy = estimate.y;
        filter.shiftOrigin(dx, dy, scale);
        const shift = (p: PlanePoint) => {
          p.x = (p.x - dx) * scale;
          p.y -= dy;
        };
        shift(anchor);
        if (anchorState) shiftState(anchorState, dx, dy, scale);
        for (const node of nodes) {
          shift(node);
          node.rx = (node.rx - dx) * scale;
          node.ry -= dy;
          shiftState(node.state, dx, dy, scale);
        }
        origin = filtered;
      }

      smooth();
      findValid();
      const { toleranceM, minChordM } = thresholds();
      const commits = simplify(nodes.length - 1, point.segment, toleranceM, minChordM, true);
      if (nodes.length > MAX_PENDING) thin();
      return { commits, progressM: total + refreshPending() };
    },
    flush() {
      if (valid < 0) {
        for (const node of nodes) for (const p of node.points) p.distanceM = total;
        nodes = [];
        return [];
      }
      // Drift after the last movement is dropped; the turns before it are kept (no next leg to wait for any more)
      const drift = nodes.slice(valid + 1);
      nodes = nodes.slice(0, valid + 1);
      const segment = nodes[0].points[0].segment;
      const { toleranceM, minChordM } = thresholds();
      const commits = simplify(nodes.length - 1, segment, toleranceM, minChordM / 2, false, 0);
      if (nodes.length > 0 && plane(anchor, nodes[nodes.length - 1]) >= config.anchorMinM) commits.push(commitTo(nodes.length - 1, segment));
      for (const node of [...nodes, ...drift]) for (const p of node.points) p.distanceM = total;
      nodes = [];
      valid = -1;
      return commits;
    },
    totalM: () => total,
    pendingM: () => pendingPath(),
    lastCommitT: () => anchor.t,
  };
}
