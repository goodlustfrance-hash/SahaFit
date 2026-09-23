import type { IntervalPlan, IntervalTarget } from "./types";

/**
 * Interval sessions: expansion of a plan into phases and progress computed from the real run.
 *
 * Progress is derived from the run timeline (active time and counted distance), never from a timer of its own: after
 * a pause, a reload or a suspension the phase shown is the one the runner is really in. A phase ends when its target
 * is reached on active time (time phase) or on counted distance (distance phase). The timeline is the engine track,
 * whose last points carry the live distance (counted distance plus the metres run since the last committed chord),
 * so a distance phase ends when the runner reaches its distance, standing still there included. Without GPS distance (treadmill,
 * signal lost) a distance phase never ends by itself: the UI offers "phase suivante", the service writes a "phase"
 * event and passes it here as a forced change.
 */

export type IntervalPhaseKind = "warmup" | "work" | "recovery" | "cooldown";

export interface IntervalPhase {
  /** Position in the expanded plan. */
  index: number;
  kind: IntervalPhaseKind;
  /** 1-based repetition for work and recovery phases, null for warm-up and cool-down. */
  repeat: number | null;
  target: IntervalTarget;
}

/** A point of the run: cumulative active time and counted distance. TrackPoint fits (with its segment). */
export interface IntervalTimelinePoint {
  activeMs: number;
  distanceM: number;
  /** Track segment. When given, distance is never interpolated across two segments (gap, pause, relocation). */
  segment?: number;
}

/** A phase change requested by the runner ("phase" event), at the run position where it happened. */
export interface ForcedPhaseChange {
  activeMs: number;
  distanceM: number;
  /**
   * Phase the runner moved to. When given, the change is idempotent: it has no effect if that phase is already
   * reached (a phase that ended by itself at the same moment is never skipped twice). Without it, the change ends
   * the phase in progress at that moment.
   */
  phaseIndex?: number;
}

export interface IntervalProgress {
  /** Current phase, phases.length once the plan is done. */
  phaseIndex: number;
  phase: IntervalPhase | null;
  /** Active time and counted distance since the start of the current phase (since the end of the plan when done). */
  phaseElapsedMs: number;
  phaseDistanceM: number;
  /** Left in the current phase, for a time phase. */
  remainingMs: number | null;
  /** Left in the current phase, for a distance phase. */
  remainingM: number | null;
  done: boolean;
}

export type IntervalAnnouncement =
  | { kind: "phase"; phaseIndex: number; phase: IntervalPhase; skipped: number }
  | { kind: "done"; skipped: number };

/** Distances are measured to the centimetre: a phase ending at 400 m is reached at 399.999… m (rounding). */
export const DISTANCE_EPSILON_M = 0.01;

/** Guard against absurd plans (a typo such as 1000 repeats). */
export const MAX_INTERVAL_REPEATS = 100;

export function isValidTarget(target: IntervalTarget | null | undefined): target is IntervalTarget {
  if (!target) return false;
  const value = target.type === "time" ? target.ms : target.meters;
  return Number.isFinite(value) && value > 0;
}

export function isValidIntervalPlan(plan: IntervalPlan): boolean {
  return (
    Number.isInteger(plan.repeats) &&
    plan.repeats >= 1 &&
    plan.repeats <= MAX_INTERVAL_REPEATS &&
    isValidTarget(plan.work) &&
    isValidTarget(plan.recovery) &&
    (plan.warmup === null || isValidTarget(plan.warmup)) &&
    (plan.cooldown === null || isValidTarget(plan.cooldown))
  );
}

/**
 * warm-up, then work/recovery repeated, then cool-down. The last repetition has no recovery: the cool-down (or the
 * end) follows the last work phase directly. Phases whose target is invalid are left out rather than ending instantly.
 */
export function expandPlan(plan: IntervalPlan): IntervalPhase[] {
  const phases: IntervalPhase[] = [];
  const push = (kind: IntervalPhaseKind, repeat: number | null, target: IntervalTarget | null) => {
    if (isValidTarget(target)) phases.push({ index: phases.length, kind, repeat, target });
  };
  const repeats = Number.isFinite(plan.repeats) ? Math.min(Math.max(Math.floor(plan.repeats), 0), MAX_INTERVAL_REPEATS) : 0;

  push("warmup", null, plan.warmup);
  for (let repeat = 1; repeat <= repeats; repeat++) {
    push("work", repeat, plan.work);
    if (repeat < repeats) push("recovery", repeat, plan.recovery);
  }
  push("cooldown", null, plan.cooldown);
  return phases;
}

interface Knot {
  a: number;
  d: number;
}

interface RunPosition {
  activeMs: number;
  distanceM: number;
}

/**
 * Cumulative distance as a piecewise linear function of active time. The engine commits distance by steps
 * (hysteresis), so a sample whose distance did not change is not a real observation of the progress: the curve goes
 * straight from one change to the next, within a segment. Across segments nothing was counted, the curve is flat.
 */
function buildKnots(timeline: readonly IntervalTimelinePoint[], now: RunPosition): Knot[] {
  const knots: Knot[] = [{ a: 0, d: 0 }];
  let lastA = 0;
  let lastD = 0;
  let previous: { segment: number | undefined; d: number; a: number; isKnot: boolean } | null = null;

  const pushKnot = (a: number, d: number) => {
    const last = knots[knots.length - 1];
    if (a === last.a && d === last.d) return;
    knots.push({ a, d });
  };

  for (const point of timeline) {
    if (!Number.isFinite(point.activeMs) || !Number.isFinite(point.distanceM)) continue;
    // Cumulative values never go backwards; a corrupt sample is clamped rather than bending the curve
    const a = Math.max(point.activeMs, lastA);
    const d = Math.max(point.distanceM, lastD);
    const newSegment = previous === null || point.segment !== previous.segment;
    if (newSegment) {
      // Close the previous segment where it really ended, open the new one at its first point
      if (previous && !previous.isKnot) pushKnot(previous.a, previous.d);
      pushKnot(a, d);
      previous = { segment: point.segment, d, a, isKnot: true };
    } else if (previous && d > previous.d) {
      pushKnot(a, d);
      previous = { segment: point.segment, d, a, isKnot: true };
    } else if (previous) {
      previous = { segment: point.segment, d, a, isKnot: false };
    }
    lastA = a;
    lastD = d;
  }
  if (previous && !previous.isKnot) pushKnot(previous.a, previous.d);
  pushKnot(Math.max(now.activeMs, lastA), Math.max(now.distanceM, lastD));
  return knots;
}

/** Active time at which the cumulative distance first reached `distanceM`. */
function activeAtDistance(knots: readonly Knot[], distanceM: number): number {
  const k = knots.findIndex((knot) => knot.d >= distanceM - DISTANCE_EPSILON_M);
  if (k <= 0) return k === 0 ? knots[0].a : knots[knots.length - 1].a;
  const before = knots[k - 1];
  const after = knots[k];
  return before.a + ((distanceM - before.d) / (after.d - before.d)) * (after.a - before.a);
}

/** Cumulative distance at active time `activeMs`. */
function distanceAtActive(knots: readonly Knot[], activeMs: number): number {
  const k = knots.findIndex((knot) => knot.a >= activeMs);
  if (k <= 0) return k === 0 ? knots[0].d : knots[knots.length - 1].d;
  const before = knots[k - 1];
  const after = knots[k];
  return before.d + ((activeMs - before.a) / (after.a - before.a)) * (after.d - before.d);
}

const nonNegative = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/**
 * Where the runner is in the plan. `timeline` holds the run points in order (the track points), `now` the current
 * cumulative values. Phase boundaries are interpolated on the timeline so that the next phase starts exactly where the
 * previous one ended (a 400 m phase ends at the interpolated time of the 400th metre).
 */
export function intervalProgress(
  phases: readonly IntervalPhase[],
  timeline: readonly IntervalTimelinePoint[],
  now: RunPosition,
  forcedPhaseChanges: readonly ForcedPhaseChange[] = [],
): IntervalProgress {
  const current: RunPosition = { activeMs: nonNegative(now.activeMs), distanceM: nonNegative(now.distanceM) };
  const knots = buildKnots(timeline, current);
  const end = knots[knots.length - 1];
  const position: RunPosition = { activeMs: end.a, distanceM: end.d };
  const forced = forcedPhaseChanges
    .filter((change) => Number.isFinite(change.activeMs) && Number.isFinite(change.distanceM))
    .filter((change) => change.activeMs <= position.activeMs)
    .sort((a, b) => a.activeMs - b.activeMs);

  let start: RunPosition = { activeMs: 0, distanceM: 0 };
  let index = 0;
  let forcedIndex = 0;

  while (index < phases.length) {
    const { target } = phases[index];
    // Natural end of the phase, if already reached
    let naturalEnd: RunPosition | null = null;
    if (target.type === "time") {
      const endActive = start.activeMs + target.ms;
      if (endActive <= position.activeMs) naturalEnd = { activeMs: endActive, distanceM: distanceAtActive(knots, endActive) };
    } else {
      const endDistance = start.distanceM + target.meters;
      if (endDistance <= position.distanceM + DISTANCE_EPSILON_M) {
        naturalEnd = { activeMs: activeAtDistance(knots, endDistance), distanceM: Math.min(endDistance, position.distanceM) };
      }
    }

    // Forced changes made before the natural end apply first; stale ones (target phase already reached) are dropped
    while (forcedIndex < forced.length && forced[forcedIndex].activeMs < start.activeMs) forcedIndex++;
    const change = forced[forcedIndex];
    if (change && (naturalEnd === null || change.activeMs < naturalEnd.activeMs)) {
      forcedIndex++;
      const nextIndex = change.phaseIndex === undefined ? index + 1 : Math.min(Math.floor(change.phaseIndex), phases.length);
      if (!(nextIndex > index)) continue;
      index = nextIndex;
      start = {
        activeMs: Math.max(change.activeMs, start.activeMs),
        distanceM: Math.max(Math.min(change.distanceM, position.distanceM), start.distanceM),
      };
      continue;
    }
    if (naturalEnd === null) break;
    index++;
    start = naturalEnd;
  }

  const phaseElapsedMs = Math.max(position.activeMs - start.activeMs, 0);
  const phaseDistanceM = Math.max(position.distanceM - start.distanceM, 0);
  if (index >= phases.length) {
    return {
      phaseIndex: phases.length,
      phase: null,
      phaseElapsedMs,
      phaseDistanceM,
      remainingMs: null,
      remainingM: null,
      done: true,
    };
  }
  const phase = phases[index];
  return {
    phaseIndex: index,
    phase,
    phaseElapsedMs,
    phaseDistanceM,
    remainingMs: phase.target.type === "time" ? Math.max(phase.target.ms - phaseElapsedMs, 0) : null,
    remainingM: phase.target.type === "distance" ? Math.max(phase.target.meters - phaseDistanceM, 0) : null,
    done: false,
  };
}

/**
 * What to announce after a new progress computation: only the phase the runner is in now. After a suspension that
 * jumped over several phases, one announcement is made (with the number of phases that were skipped), never a burst.
 * `prevPhaseIndex` null means nothing has been announced yet.
 */
export function announcementsToMake(prevPhaseIndex: number | null, progress: IntervalProgress): IntervalAnnouncement[] {
  if (prevPhaseIndex !== null && progress.phaseIndex <= prevPhaseIndex) return [];
  const skipped = prevPhaseIndex === null ? 0 : Math.max(progress.phaseIndex - prevPhaseIndex - 1, 0);
  if (progress.done || !progress.phase) return [{ kind: "done", skipped }];
  return [{ kind: "phase", phaseIndex: progress.phaseIndex, phase: progress.phase, skipped }];
}
