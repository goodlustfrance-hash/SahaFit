/**
 * Test helpers: deterministic synthetic runs for the running engine.
 *
 * A path is a list of pieces (straight lines, circular arcs, instantaneous turns, stops) run at known speeds, so the
 * true distance is known exactly. It is sampled at a fixed interval, optionally perturbed by Gaussian noise
 * (independent, or AR(1) correlated like real GPS drift) drawn from a seeded PRNG, and turned into records.
 * Nothing here is random unless a seed is given, and the same seed always gives the same track.
 */
import { fromLocal } from "../geo";

import type { RawFix, RunConfig, RunEventData, RunEventType, RunFixRecord, RunRecord, StepSource } from "../types";
import type { LatLon } from "../geo";

/** Arbitrary but fixed place (Paris, Champ-de-Mars) used as the origin of synthetic tracks. */
export const TEST_ORIGIN: LatLon = { lat: 48.8556, lon: 2.2986 };
/** 2026-09-01T08:00:00Z, the start time of synthetic runs. */
export const T0 = Date.UTC(2026, 8, 1, 8, 0, 0);

/** Mulberry32: small, fast, deterministic PRNG returning numbers in [0, 1). */
export function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let r = state;
    r = Math.imul(r ^ (r >>> 15), r | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Standard normal numbers (Box-Muller) from a seeded PRNG. */
export function createGaussian(seed: number): () => number {
  const uniform = createPrng(seed);
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const value = spare;
      spare = null;
      return value;
    }
    const u1 = Math.max(uniform(), 1e-12);
    const u2 = uniform();
    const radius = Math.sqrt(-2 * Math.log(u1));
    spare = radius * Math.sin(2 * Math.PI * u2);
    return radius * Math.cos(2 * Math.PI * u2);
  };
}

export type PathPiece =
  | { kind: "line"; lengthM: number; speedMps: number }
  /** Circular arc; a positive angle turns left (counter-clockwise), a negative one turns right. */
  | { kind: "arc"; radiusM: number; angleDeg: number; speedMps: number }
  /** Instantaneous change of heading (a sharp corner). */
  | { kind: "turn"; angleDeg: number }
  | { kind: "stand"; durationMs: number };

export interface PathSample {
  t: number;
  /** Metres east of the origin. */
  x: number;
  /** Metres north of the origin. */
  y: number;
  /** Exact distance travelled along the path since its beginning. */
  trueDistanceM: number;
}

interface Pose {
  x: number;
  y: number;
  /** Heading in radians, counter-clockwise from the east. */
  heading: number;
}

const DEG = Math.PI / 180;

const pieceLength = (piece: PathPiece) => {
  if (piece.kind === "line") return piece.lengthM;
  if (piece.kind === "arc") return piece.radiusM * Math.abs(piece.angleDeg) * DEG;
  return 0;
};

const pieceDurationMs = (piece: PathPiece) => {
  if (piece.kind === "stand") return piece.durationMs;
  if (piece.kind === "turn") return 0;
  return (pieceLength(piece) / piece.speedMps) * 1000;
};

/** Pose after running `s` metres into `piece` from `start`. */
const advance = (start: Pose, piece: PathPiece, s: number): Pose => {
  if (piece.kind === "line") {
    return { x: start.x + Math.cos(start.heading) * s, y: start.y + Math.sin(start.heading) * s, heading: start.heading };
  }
  if (piece.kind === "turn") return { ...start, heading: start.heading + piece.angleDeg * DEG };
  if (piece.kind === "stand") return start;
  const left = piece.angleDeg >= 0;
  const r = piece.radiusM;
  const phi = s / r;
  const sign = left ? 1 : -1;
  // Centre of the circle on the inner side of the turn
  const cx = start.x - sign * r * Math.sin(start.heading);
  const cy = start.y + sign * r * Math.cos(start.heading);
  const heading = start.heading + sign * phi;
  return { x: cx + sign * r * Math.sin(heading), y: cy - sign * r * Math.cos(heading), heading };
};

export interface SampleOptions {
  startTime?: number;
  intervalMs?: number;
  /** Initial heading in degrees, counter-clockwise from the east (0 = east, 90 = north). */
  headingDeg?: number;
}

/** Samples the path every `intervalMs` from its beginning to its end (the end is always included). */
export function samplePath(pieces: PathPiece[], options: SampleOptions = {}): PathSample[] {
  const startTime = options.startTime ?? T0;
  const intervalMs = options.intervalMs ?? 1000;
  const totalMs = pieces.reduce((sum, piece) => sum + pieceDurationMs(piece), 0);

  const samples: PathSample[] = [];
  const at = (elapsedMs: number): PathSample => {
    let pose: Pose = { x: 0, y: 0, heading: (options.headingDeg ?? 0) * DEG };
    let remaining = elapsedMs;
    let travelled = 0;
    for (const piece of pieces) {
      const duration = pieceDurationMs(piece);
      if (piece.kind === "turn") {
        pose = advance(pose, piece, 0);
        continue;
      }
      if (remaining <= duration) {
        const share = duration > 0 ? remaining / duration : 0;
        const s = pieceLength(piece) * share;
        pose = advance(pose, piece, s);
        travelled += s;
        return { t: startTime + elapsedMs, x: pose.x, y: pose.y, trueDistanceM: travelled };
      }
      pose = advance(pose, piece, pieceLength(piece));
      travelled += pieceLength(piece);
      remaining -= duration;
    }
    return { t: startTime + elapsedMs, x: pose.x, y: pose.y, trueDistanceM: travelled };
  };

  for (let elapsed = 0; elapsed < totalMs - 1e-6; elapsed += intervalMs) samples.push(at(elapsed));
  samples.push(at(totalMs));
  return samples;
}

/** Total length of a path in metres. */
export function pathLength(pieces: PathPiece[]): number {
  return pieces.reduce((sum, piece) => sum + pieceLength(piece), 0);
}

/** Standard 400 m track (lane 1): two 84.39 m straights and two half circles. Runs counter-clockwise. */
export function trackLoop(speedMps: number): PathPiece[] {
  const straight = 84.39;
  const radius = (400 - 2 * straight) / (2 * Math.PI);
  return [
    { kind: "line", lengthM: straight, speedMps },
    { kind: "arc", radiusM: radius, angleDeg: 180, speedMps },
    { kind: "line", lengthM: straight, speedMps },
    { kind: "arc", radiusM: radius, angleDeg: 180, speedMps },
  ];
}

export interface NoiseOptions {
  /** Standard deviation of the position error on each axis (m). */
  sigmaM: number;
  /** Correlation between two consecutive errors (AR(1)); 0 = independent noise. */
  rho?: number;
  seed: number;
}

/** Adds stationary Gaussian noise (independent or AR(1) correlated) to the samples, per axis. */
export function addNoise(samples: PathSample[], noise: NoiseOptions): PathSample[] {
  const gaussian = createGaussian(noise.seed);
  const rho = noise.rho ?? 0;
  const innovation = noise.sigmaM * Math.sqrt(1 - rho * rho);
  let ex = gaussian() * noise.sigmaM;
  let ey = gaussian() * noise.sigmaM;
  return samples.map((sample, index) => {
    if (index > 0) {
      ex = rho * ex + innovation * gaussian();
      ey = rho * ey + innovation * gaussian();
    }
    return { ...sample, x: sample.x + ex, y: sample.y + ey };
  });
}

export interface FixOptions {
  origin?: LatLon;
  /** Reported accuracy (m), null = not reported. Default 5. */
  accuracy?: number | null;
  /** Delay between the fix timestamp and its reception (ms). Default 200. */
  receiveDelayMs?: number;
  /** Altitude to report, as a function of the sample; null when omitted. */
  altitude?: (sample: PathSample, index: number) => number | null;
  altitudeAccuracy?: number | null;
  /** Speed to report; null when omitted. */
  speed?: (sample: PathSample, index: number) => number | null;
}

/** Turns samples into raw fixes. */
export function toFixes(samples: PathSample[], options: FixOptions = {}): RawFix[] {
  const origin = options.origin ?? TEST_ORIGIN;
  const accuracy = options.accuracy === undefined ? 5 : options.accuracy;
  const delay = options.receiveDelayMs ?? 200;
  return samples.map((sample, index) => {
    const { lat, lon } = fromLocal(origin, sample.x, sample.y);
    const altitude = options.altitude ? options.altitude(sample, index) : null;
    return {
      timestamp: sample.t,
      receivedAt: sample.t + delay,
      lat,
      lon,
      accuracy,
      altitude,
      altitudeAccuracy: altitude === null ? null : (options.altitudeAccuracy ?? 5),
      speed: options.speed ? options.speed(sample, index) : null,
      heading: null,
    };
  });
}

export interface RunLog {
  records: RunRecord[];
  event(type: RunEventType, at: number, data?: RunEventData): RunLog;
  fix(raw: RawFix): RunFixRecord;
  fixes(raws: RawFix[]): RunLog;
  steps(at: number, total: number, source?: StepSource, baseline?: boolean): RunLog;
}

/** Builds a record log with increasing seq numbers, in the order of the calls. */
export function createRunLog(firstSeq = 1): RunLog {
  let seq = firstSeq;
  const log: RunLog = {
    records: [],
    event(type, at, data) {
      log.records.push(data ? { kind: "event", seq: seq++, type, at, data } : { kind: "event", seq: seq++, type, at });
      return log;
    },
    fix(raw) {
      const record: RunFixRecord = { kind: "fix", seq: seq++, ...raw };
      log.records.push(record);
      return record;
    },
    fixes(raws) {
      raws.forEach((raw) => log.fix(raw));
      return log;
    },
    steps(at, total, source = "native", baseline) {
      log.records.push(baseline ? { kind: "steps", seq: seq++, at, total, source, baseline } : { kind: "steps", seq: seq++, at, total, source });
      return log;
    },
  };
  return log;
}

/** A complete run: start at the first sample, the fixes, finish at the last sample. */
export function simpleRun(fixes: RawFix[], options: { startAt?: number; finishAt?: number } = {}): RunRecord[] {
  const log = createRunLog();
  log.event("start", options.startAt ?? fixes[0]?.timestamp ?? T0);
  log.fixes(fixes);
  log.event("finish", options.finishAt ?? fixes[fixes.length - 1]?.timestamp ?? T0);
  return log.records;
}

export interface TimedEvent {
  type: RunEventType;
  at: number;
  data?: RunEventData;
}

const OPENING_EVENTS: RunEventType[] = ["start", "resume", "auto_resume", "restore"];

/**
 * One log with fixes and events ordered by time. A fix taken exactly at the time of an event belongs to the
 * recording: it comes after start / resume / auto_resume / restore, and before the other events (pause, finish...).
 */
export function mergeRecords(fixes: RawFix[], events: TimedEvent[]): RunRecord[] {
  const log = createRunLog();
  const sorted = [...events].sort((a, b) => a.at - b.at);
  const before = (event: TimedEvent, fix: RawFix) =>
    event.at < fix.timestamp || (event.at === fix.timestamp && OPENING_EVENTS.includes(event.type));
  let next = 0;
  for (const fix of fixes) {
    while (next < sorted.length && before(sorted[next], fix)) {
      log.event(sorted[next].type, sorted[next].at, sorted[next].data);
      next++;
    }
    log.fix(fix);
  }
  for (; next < sorted.length; next++) log.event(sorted[next].type, sorted[next].at, sorted[next].data);
  return log.records;
}

/** A run configuration for tests: free run, default settings, no weight and no step length unless given. */
export function testRunConfig(overrides: Partial<RunConfig> = {}): RunConfig {
  return {
    mode: "free",
    goal: null,
    intervals: null,
    settings: { autoPause: false, autoLapMeters: 1000, voice: false, vibrate: false, keepScreenOn: false, countSteps: true },
    weightKg: null,
    weightSource: null,
    stepLengthM: null,
    stepLengthSource: null,
    ...overrides,
  };
}
