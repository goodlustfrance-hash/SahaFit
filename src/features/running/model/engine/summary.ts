/**
 * Builds the RunSummary from a read-only view of the engine state (track-engine.ts rules 2, 6-14).
 * Pure: the same state and `now` always give the same summary, and nothing here mutates the state.
 * Linear in the number of accepted points (no sorting), so it can run every second during a run.
 */
import { RUN_ALGORITHM_VERSION } from "../types";
import { elevationFromTrack, medianOfSorted, stepSummary, unionLength } from "./metrics";
import { computeLaps } from "./laps";
import { activeKcalForInterval, CALORIE_MODEL } from "../calories";

import type {
  CalorieEstimate,
  FixStatus,
  GapSummary,
  QualityFlag,
  RunStatus,
  RunSummary,
  SegmentSummary,
  TrackPoint,
} from "../types";
import type { Timeline } from "./timeline";
import type { StepTotals } from "./steps";
import type { Commit } from "./odometer";
import type { EngineConfig } from "../config";

/** Minimum observed share of the active time for a calorie estimate that is not flagged partial. */
const CALORIE_MIN_COVERAGE = 0.9;
/** "few_points": less than one accepted fix per this many ms of active time, over more than a minute. */
const FEW_POINTS_MIN_ACTIVE_MS = 60_000;
const FEW_POINTS_MS_PER_FIX = 10_000;
/** Window over which the progress of the counted distance decides whether the runner is moving. */
const MOVING_WINDOW_MS = 10_000;

export interface SegmentSpan {
  firstT: number;
  lastT: number;
  /** Time of the last committed point of the segment (its first point when nothing was committed). */
  lastCommitT: number;
}

export interface OpenSegmentView extends SegmentSpan {
  index: number;
  pointCount: number;
  firstPointIndex: number;
  startDistanceM: number;
  lastReceivedAt: number;
}

export interface LapEventMark {
  at: number;
  distanceM: number;
  pointCount: number;
}

export interface SummaryState {
  ec: EngineConfig;
  treadmill: boolean;
  manualDistanceM: number | null;
  weightKg: number | null;
  stepLengthM: number | null;
  autoLapMeters: number | null;
  status: RunStatus;
  timeline: Timeline;
  track: readonly TrackPoint[];
  /** Counted distance at a point: final for committed points, provisional (with the pending chord) after them. */
  progressAt(index: number): number;
  altitudes: ReadonlyArray<number | null>;
  commits: readonly Commit[];
  closedSegments: ReadonlyArray<SegmentSpan & { summary: SegmentSummary }>;
  current: OpenSegmentView | null;
  gaps: readonly GapSummary[];
  lapMarks: readonly LapEventMark[];
  totalDistanceM: number;
  statusCounts: ReadonlyMap<FixStatus, number>;
  acceptedAccuracies: readonly number[];
  stepTotals: StepTotals;
  fixClockAdjustments: number;
  hiddenCount: number;
  backgroundInterrupted: boolean;
  recovered: boolean;
}

/**
 * Current pace over the last currentPaceWindowMs of the current segment (counted distance including the pending
 * chord). null when too short, too slow, not recording, or when the last fix is older than gapMs.
 */
function currentPace(state: SummaryState, now: number): number | null {
  const { current, track, ec } = state;
  if (state.status !== "recording" || !current || current.pointCount < 2) return null;
  if (now - current.lastReceivedAt > ec.gapMs) return null;
  const lastIndex = track.length - 1;
  const last = track[lastIndex];
  let oldest = lastIndex;
  while (oldest > current.firstPointIndex && track[oldest - 1].t >= last.t - ec.currentPaceWindowMs) oldest--;
  const distance = state.progressAt(lastIndex) - state.progressAt(oldest);
  const time = last.activeMs - track[oldest].activeMs;
  if (!(distance >= ec.currentPaceMinDistanceM) || !(time >= ec.currentPaceMinMs)) return null;
  const pace = time / 1000 / (distance / 1000);
  return Number.isFinite(pace) && pace > 0 && pace <= ec.maxDisplayedPaceSecPerKm ? pace : null;
}

/**
 * Observed time in which the counted distance progressed at movingSpeedMps or more over the last
 * MOVING_WINDOW_MS. The Kalman speed is not used for this: GPS noise biases its magnitude upwards (a still phone
 * reads 0.5 to 1 m/s), which counted about 80 % of a 10 min stop as moving time in the noise tests.
 */
function movingTime(state: SummaryState, activeMs: number): number {
  const { track } = state;
  const act = (index: number) => Math.min(activeMs, track[index].activeMs);
  let moving = 0;
  let from = 0;
  for (let i = 1; i < track.length; i++) {
    if (track[i].segment !== track[i - 1].segment) {
      from = i;
      continue;
    }
    while (from < i - 1 && (track[from].segment !== track[i].segment || track[from].t < track[i].t - MOVING_WINDOW_MS)) from++;
    const windowMs = act(i) - act(from);
    const windowM = state.progressAt(i) - state.progressAt(from);
    if (windowMs > 0 && windowM / (windowMs / 1000) >= state.ec.movingSpeedMps) moving += Math.max(0, act(i) - act(i - 1));
  }
  return moving;
}

export function buildSummary(state: SummaryState, now: number): RunSummary {
  const { ec, timeline, treadmill, weightKg, current } = state;
  const startAt = timeline.startAt();
  const finishAt = timeline.finishAt();
  const lastEventAt = timeline.lastEventAt();
  const safeNow = Number.isFinite(now) ? now : (lastEventAt ?? 0);
  const end = finishAt ?? Math.max(safeNow, lastEventAt ?? safeNow);
  const elapsedMs = startAt === null ? 0 : Math.max(0, end - startAt);
  const pausedMs = startAt === null ? 0 : Math.min(elapsedMs, Math.max(0, timeline.pausedMs(end)));
  const activeMs = Math.max(0, elapsedMs - pausedMs);
  const act = (t: number) => Math.min(activeMs, timeline.activeAt(t, end));

  // Segments and observed time
  const segments: SegmentSummary[] = state.closedSegments.map((segment) => segment.summary);
  const spans: SegmentSpan[] = [...state.closedSegments];
  if (current) {
    segments.push({
      index: current.index,
      startT: current.firstT,
      endT: current.lastT,
      distanceM: state.totalDistanceM - current.startDistanceM,
      pointCount: current.pointCount,
      endReason: "open",
    });
    spans.push(current);
  }
  const observedMs = Math.min(
    activeMs,
    spans.reduce((sum, span) => sum + Math.max(0, act(span.lastT) - act(span.firstT)), 0),
  );
  const gapIntervals = state.gaps.map((gap) => [act(gap.from), act(gap.to)] as const);
  const unobservedMs = Math.min(activeMs, unionLength(gapIntervals));
  const coverage = activeMs > 0 ? Math.min(1, Math.max(0, observedMs / activeMs)) : 1;

  // Distance
  const acceptedFixes = state.statusCounts.get("accepted") ?? 0;
  const { stepTotals, stepLengthM } = state;
  let distanceM = 0;
  let distanceSource: RunSummary["distanceSource"] = "none";
  if (!treadmill) {
    distanceM = state.totalDistanceM;
    distanceSource = acceptedFixes > 0 ? "gps" : "none";
  } else if (state.manualDistanceM !== null) {
    distanceM = state.manualDistanceM;
    distanceSource = "manual";
  } else if (stepTotals.source !== null && stepTotals.count > 0 && stepLengthM !== null) {
    distanceM = stepTotals.count * stepLengthM;
    distanceSource = "steps_estimate";
  }
  const speedTimeMs = distanceSource === "gps" ? observedMs : activeMs;
  const hasAverage = distanceM >= 1 && speedTimeMs > 0;
  const avgSpeedMps = hasAverage ? distanceM / (speedTimeMs / 1000) : null;
  const avgPaceSecPerKm = hasAverage ? speedTimeMs / 1000 / (distanceM / 1000) : null;

  const movingMs = treadmill ? null : Math.min(observedMs, movingTime(state, activeMs));

  // Calories: per committed chord, plus the uncounted tail of each segment at standing MET
  let calories: CalorieEstimate;
  if (weightKg === null) {
    calories = { status: "unavailable", activeKcal: null, reason: "no_weight", weightKg: null, model: CALORIE_MODEL };
  } else if (!(distanceM > 0)) {
    calories = { status: "unavailable", activeKcal: null, reason: "no_speed_data", weightKg, model: CALORIE_MODEL };
  } else if (distanceSource === "gps") {
    let kcal = 0;
    for (const commit of state.commits) kcal += activeKcalForInterval(commit.chordM, act(commit.t) - act(commit.fromT), weightKg);
    for (const span of spans) kcal += activeKcalForInterval(0, act(span.lastT) - act(span.lastCommitT), weightKg);
    const partial = unobservedMs > 0 || coverage < CALORIE_MIN_COVERAGE;
    calories = { status: partial ? "partial" : "estimated", activeKcal: kcal, reason: null, weightKg, model: CALORIE_MODEL };
  } else {
    const kcal = activeKcalForInterval(distanceM, activeMs, weightKg);
    calories = { status: "estimated", activeKcal: kcal, reason: null, weightKg, model: CALORIE_MODEL };
  }

  const laps = computeLaps({
    track: state.track,
    manual: state.lapMarks.map((mark) => ({ activeMs: act(mark.at), distanceM: mark.distanceM, pointCount: mark.pointCount })),
    autoLapMeters: treadmill ? null : state.autoLapMeters,
    totalDistanceM: distanceM,
    activeMs,
    finished: state.status === "finished",
    gaps: gapIntervals,
    perLapDistance: !treadmill,
  });

  // Quality
  const rejected: Partial<Record<FixStatus, number>> = {};
  state.statusCounts.forEach((count, fixStatus) => {
    if (fixStatus !== "accepted" && count > 0) rejected[fixStatus] = count;
  });
  const medianAccuracyM = medianOfSorted(state.acceptedAccuracies);
  const clockAdjustments = timeline.clockAdjustments() + state.fixClockAdjustments;
  const flags: QualityFlag[] = [];
  if (state.gaps.length > 0 || state.recovered) flags.push("partial");
  if (medianAccuracyM !== null && medianAccuracyM > ec.weakAccuracyM) flags.push("low_accuracy");
  if (!treadmill && activeMs > FEW_POINTS_MIN_ACTIVE_MS && acceptedFixes < activeMs / FEW_POINTS_MS_PER_FIX) flags.push("few_points");
  if (treadmill || (startAt !== null && acceptedFixes === 0)) flags.push("no_gps");
  if (distanceSource === "manual") flags.push("manual_distance");
  if (state.recovered) flags.push("recovered");
  if (clockAdjustments > 0) flags.push("clock_adjusted");
  if (state.backgroundInterrupted) flags.push("background_interrupted");

  return {
    algorithmVersion: RUN_ALGORITHM_VERSION,
    status: state.status,
    pauseKind: state.status === "paused" ? (timeline.currentPause()?.kind ?? null) : null,
    startedAt: startAt,
    endedAt: finishAt,
    elapsedMs,
    activeMs,
    pausedMs,
    observedMs,
    movingMs,
    unobservedMs,
    distanceM,
    distanceSource,
    avgSpeedMps,
    avgPaceSecPerKm,
    currentPaceSecPerKm: currentPace(state, safeNow),
    laps,
    segments,
    gaps: state.gaps.map((gap) => ({ ...gap })),
    quality: {
      acceptedFixes,
      rejected,
      medianAccuracyM,
      gapCount: state.gaps.length,
      unobservedMs,
      coverage,
      clockAdjustments,
      hiddenCount: state.hiddenCount,
      flags,
    },
    calories,
    steps: stepSummary({
      totals: stepTotals,
      activeMs,
      gps: distanceSource === "gps" ? { distanceM, observedMs } : null,
      stepLengthM,
    }),
    elevation: treadmill ? { status: "unavailable", gainM: null, lossM: null } : elevationFromTrack(state.track, state.altitudes, observedMs, ec),
  };
}
