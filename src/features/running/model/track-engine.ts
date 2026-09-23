/**
 * Run engine: folds the record log (events, GPS fixes, step samples) into a RunSummary, a trace and a status per fix.
 * The same fold runs live (record by record) and after a restart or on the server (replay), so the numbers are
 * identical everywhere. Everything is deterministic: no clock is read, `now` is always passed in.
 *
 * 1. Status: "preparing" until "start", then recording / paused / finished. pause → manual pause; auto_pause →
 *    automatic pause, only while recording; resume ends any pause; auto_resume ends ONLY an automatic pause (a
 *    manual pause is never ended automatically; a "pause" during an automatic pause makes it manual); finish ends
 *    the run and every later record is ignored. "restore" keeps the status, breaks the segment and records an
 *    "app_interrupted" gap from data.lastSeenAt; "hidden" while recording counts a background interruption.
 * 2. Time: elapsed = (finish or now) − start; paused = union of pause intervals; active = elapsed − paused.
 *    auto_pause / auto_resume take effect at data.since, clamped between the previous event and the event. Event
 *    times that go backwards are clamped and counted (clock_adjusted); see engine/timeline.ts.
 *    A pause starting in the past updates the active time of the points recorded after its beginning, and the valid
 *    fixes received since data.since of an auto_resume are processed again as recorded fixes (no lost departure).
 * 3. Fix validation (engine/fix-input.ts): device timestamps are first shifted by the device clock offset (a
 *    constant offset between the GPS clock and the system clock, estimated from the reception delays), then:
 *    invalid, stale (cached, or older than the start), duplicate (same time
 *    as the previous processed fix), out_of_order (older). relocationFixes consecutive, increasing out_of_order fixes
 *    mean that the device clock was set back: they are shifted after the previous fix (clock rebase, new segment,
 *    clockAdjustments++). Before the start, while paused, before the resume time or after the finish → "paused".
 *    accuracy > rejectAccuracyM → "inaccurate".
 * 4. Jumps: a fix is a candidate when (d − accuracy allowance) / max(dt, 1 s) > maxSpeedMps from the last accepted
 *    raw point. A fix consistent with that point is accepted and pending candidates become "jump". relocationFixes
 *    mutually consistent candidates are a real displacement (tunnel exit): relocation gap, new segment from the first
 *    candidate, all of them accepted. The filter is never blocked.
 * 5. Segments open at start, resume, auto_resume, restore, relocation, clock rebase and after a silence longer than
 *    gapMs between two accepted fixes ("signal_lost" gap). Unobserved active time at the beginning or at the end of a
 *    segment longer than gapMs (GPS lost before a pause, no fix after a start) is also a "signal_lost" gap, so that
 *    laps and calories know it. Distance is never counted across segments; the Kalman filter restarts at the first
 *    accepted fix of each segment.
 * 6. Distance: Kalman smoothing and anchor hysteresis, see engine/odometer.ts. TrackPoint.distanceM / activeMs are
 *    the cumulative counted distance and active time at that point.
 * 7. Laps: engine/laps.ts (automatic laps interpolated between points, manual laps at the event, final lap).
 *    A manual lap first commits the displacement not counted yet, so the lap gets the metres run up to the press.
 * 8. observedMs = Σ over segments of (active time of the last point − active time of the first point);
 *    unobservedMs = union of the gaps within active time. Average speed and pace use observedMs for GPS distance
 *    (time and distance cover the same intervals) and activeMs for a manual distance. movingMs = observed time where
 *    the counted distance progresses at movingSpeedMps or more over 10 s (not the Kalman speed: noise biases it
 *    upwards). Current pace: over the last currentPaceWindowMs of the current segment (counted distance including the
 *    part not committed yet), null when too short, too slow, not recording or when the last fix is older than gapMs.
 * 9. Treadmill: fixes are "paused"; distance = manual distance, else steps × step length, else 0.
 * 10. Calories (calories.ts): per committed chord with its own duration (and the uncounted tail of each segment at
 *    standing MET); active time without observation is not estimated → "partial". Treadmill: one interval.
 * 11. Steps: engine/steps.ts; 12. Elevation: engine/metrics.ts; 13. Quality flags; 14. Signal indicator from the
 *    last valid fix only (age and accuracy), independent of the run status.
 * This file holds the fold (state changes); the summary is assembled from that state in engine/summary.ts.
 * Nothing is logged: coordinates, weight and personal data never leave this module.
 */
import { haversineM } from "./geo";
import { createTimeline } from "./engine/timeline";
import { buildSummary } from "./engine/summary";
import { createStepCounter } from "./engine/steps";
import { createSegmentOdometer } from "./engine/odometer";
import { insertSorted } from "./engine/metrics";
import { checkFix, createClockOffsetEstimator } from "./engine/fix-input";
import { DEFAULT_ENGINE_CONFIG } from "./config";

import type {
  FixStatus,
  GapSummary,
  GpsSignal,
  PauseKind,
  RawFix,
  RunConfig,
  RunEventRecord,
  RunFixRecord,
  RunRecord,
  RunStatus,
  RunSummary,
  SegmentEndReason,
  SegmentSummary,
  TrackPoint,
} from "./types";
import type { LapEventMark, SegmentSpan } from "./engine/summary";
import type { Commit, SegmentOdometer } from "./engine/odometer";
import type { EngineConfig } from "./config";

export interface RunEngine {
  /**
   * Apply one record. Records MUST be given in seq order; a seq already applied is ignored (idempotent).
   * Returns the status of a fix as decided now (a "candidate" or "paused" fix may be resolved later, see
   * fixStatuses()), null for other records. A repeated fix returns its current status.
   */
  apply(record: RunRecord): FixStatus | null;
  /** Cheap enough to call every second (linear in the number of accepted points, no sorting). */
  summary(now: number): RunSummary;
  /**
   * Accepted points, append-only. The last points of the current chord (at most anchorMaxM of distance) get their
   * final distanceM when the chord is committed, and an automatic pause starting in the past updates the activeMs of
   * the points recorded after its beginning; nothing else changes once appended.
   */
  track(): readonly TrackPoint[];
  /** seq → current status (candidates are resolved as "accepted" or "jump"). */
  fixStatuses(): ReadonlyMap<number, FixStatus>;
  signal(now: number): { signal: GpsSignal; accuracyM: number | null; lastFixAt: number | null };
  /** Last valid fix (any status except invalid, duplicate, out_of_order and stale). */
  lastFix(): RawFix | null;
  /** "preparing" until "start", then recording / paused / finished. */
  status(): RunStatus;
  pauseKind(): PauseKind | null;
  /** Latest time carried by an applied record (event time, fix reception time, step sample time). */
  lastRecordAt(): number | null;
}

export interface RunEngineOptions {
  engineConfig?: EngineConfig;
  manualDistanceM?: number | null;
}

interface EngineFix {
  seq: number;
  /** Engine time: normalized device time plus the clock rebase offset. */
  t: number;
  raw: RawFix;
}

interface AcceptedRef {
  t: number;
  lat: number;
  lon: number;
  accuracy: number | null;
}

interface OpenSegment {
  index: number;
  firstT: number;
  lastT: number;
  lastReceivedAt: number;
  pointCount: number;
  firstPointIndex: number;
  startDistanceM: number;
  odometer: SegmentOdometer;
}

interface ClosedSegment extends SegmentSpan {
  summary: SegmentSummary;
}

/** Valid fixes kept while paused, to be processed again when an auto_resume starts in the past. */
const PAUSED_BUFFER_MAX = 300;
/** Spacing given to the first fix after a clock rebase (the real spacing is unknown; 1 s is the usual GPS rate). */
const REBASE_SPACING_MS = 1_000;

const positiveOrNull = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
const nonNegativeOrNull = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;

export function createRunEngine(config: RunConfig, options: RunEngineOptions = {}): RunEngine {
  const ec = options.engineConfig ?? DEFAULT_ENGINE_CONFIG;
  const treadmill = config.mode === "treadmill";
  const manualDistanceM = treadmill ? nonNegativeOrNull(options.manualDistanceM) : null;
  const weightKg = positiveOrNull(config.weightKg);
  const stepLengthM = positiveOrNull(config.stepLengthM);
  const autoLapMeters = positiveOrNull(config.settings?.autoLapMeters);

  const timeline = createTimeline();
  const steps = createStepCounter();
  let status: RunStatus = "preparing";
  const applied = new Set<number>();
  let lastRecordAt: number | null = null;

  const statuses = new Map<number, FixStatus>();
  const statusCounts = new Map<FixStatus, number>();
  const setStatus = (seq: number, next: FixStatus) => {
    const previous = statuses.get(seq);
    if (previous === next) return;
    if (previous) statusCounts.set(previous, (statusCounts.get(previous) ?? 1) - 1);
    statuses.set(seq, next);
    statusCounts.set(next, (statusCounts.get(next) ?? 0) + 1);
  };

  const track: TrackPoint[] = [];
  const progress: number[] = [];
  const altitudes: Array<number | null> = [];
  /** Index of the last point whose distance is final (points after it wait for the next commit). */
  let committedIndex = -1;
  const commits: Commit[] = [];
  const closedSegments: ClosedSegment[] = [];
  let current: OpenSegment | null = null;
  let segmentOpen = false;
  let segmentOpenAt: number | null = null;
  let recordingSince: number | null = null;
  let totalDistanceM = 0;
  const gaps: GapSummary[] = [];
  const lapMarks: LapEventMark[] = [];

  let lastAccepted: AcceptedRef | null = null;
  let candidates: EngineFix[] = [];
  let lastProcessedT: number | null = null;
  let rebaseBuffer: EngineFix[] = [];
  let fixClockOffset = 0;
  const deviceClock = createClockOffsetEstimator();
  let fixClockAdjustments = 0;
  let lastValid: RawFix | null = null;
  const pausedBuffer: EngineFix[] = [];
  const acceptedAccuracies: number[] = [];
  let hiddenCount = 0;
  let backgroundInterrupted = false;
  let recovered = false;

  // ------------------------------------------------------------------------------------------------------------
  // Segments
  // ------------------------------------------------------------------------------------------------------------

  const recordCommit = (commit: Commit | null) => {
    if (!commit) return;
    commits.push(commit);
    committedIndex = track.length - 1;
    if (current) totalDistanceM = current.odometer.totalM();
  };

  const rejectCandidates = () => {
    for (const candidate of candidates) setStatus(candidate.seq, "jump");
    candidates = [];
  };

  const openSegment = (at: number) => {
    if (treadmill) return;
    segmentOpen = true;
    segmentOpenAt = at;
  };

  /** Closes the current segment. With `closeAt`, unobserved time before it longer than gapMs becomes a gap. */
  const closeSegment = (closeAt: number | null, reason: SegmentEndReason) => {
    rejectCandidates();
    if (current) {
      recordCommit(current.odometer.flush());
      if (closeAt !== null && closeAt - current.lastT > ec.gapMs) {
        gaps.push({ from: current.lastT, to: closeAt, reason: "signal_lost", straightLineM: null });
      }
      closedSegments.push({
        summary: {
          index: current.index,
          startT: current.firstT,
          endT: current.lastT,
          distanceM: totalDistanceM - current.startDistanceM,
          pointCount: current.pointCount,
          endReason: reason,
        },
        firstT: current.firstT,
        lastT: current.lastT,
        lastCommitT: current.odometer.lastCommitT(),
      });
      current = null;
    } else if (segmentOpen && closeAt !== null && segmentOpenAt !== null && closeAt - segmentOpenAt > ec.gapMs) {
      gaps.push({ from: segmentOpenAt, to: closeAt, reason: "signal_lost", straightLineM: null });
    }
    segmentOpen = false;
    segmentOpenAt = null;
  };

  // ------------------------------------------------------------------------------------------------------------
  // Fixes
  // ------------------------------------------------------------------------------------------------------------

  const consistent = (from: AcceptedRef, fix: EngineFix) => {
    const distance = haversineM(from.lat, from.lon, fix.raw.lat, fix.raw.lon);
    const dt = Math.max(fix.t - from.t, 1000) / 1000;
    const allowance = (from.accuracy ?? ec.defaultAccuracyM) + (fix.raw.accuracy ?? ec.defaultAccuracyM);
    return (distance - allowance) / dt <= ec.maxSpeedMps;
  };

  const refOf = (fix: EngineFix): AcceptedRef => ({ t: fix.t, lat: fix.raw.lat, lon: fix.raw.lon, accuracy: fix.raw.accuracy });

  const accept = (fix: EngineFix) => {
    if (current && fix.t - current.lastT > ec.gapMs) {
      const straightLineM = lastAccepted ? haversineM(lastAccepted.lat, lastAccepted.lon, fix.raw.lat, fix.raw.lon) : null;
      gaps.push({ from: current.lastT, to: fix.t, reason: "signal_lost", straightLineM });
      closeSegment(null, "gap");
      openSegment(fix.t);
    }
    if (!current && segmentOpenAt !== null && fix.t - segmentOpenAt > ec.gapMs) {
      gaps.push({ from: segmentOpenAt, to: fix.t, reason: "signal_lost", straightLineM: null });
    }
    const previousPoint = track[track.length - 1];
    const point: TrackPoint = {
      seq: fix.seq,
      t: fix.t,
      lat: fix.raw.lat,
      lon: fix.raw.lon,
      sLat: fix.raw.lat,
      sLon: fix.raw.lon,
      accuracy: fix.raw.accuracy,
      altitude: fix.raw.altitude,
      segment: current ? current.index : closedSegments.length,
      distanceM: totalDistanceM,
      activeMs: Math.max(timeline.activeAt(fix.t), previousPoint ? previousPoint.activeMs : 0),
    };
    track.push(point);
    const usableAltitude =
      fix.raw.altitude !== null && fix.raw.altitudeAccuracy !== null && fix.raw.altitudeAccuracy <= ec.maxAltitudeAccuracyM
        ? fix.raw.altitude
        : null;
    altitudes.push(usableAltitude);

    if (!current) {
      current = {
        index: point.segment,
        firstT: fix.t,
        lastT: fix.t,
        lastReceivedAt: fix.raw.receivedAt,
        pointCount: 1,
        firstPointIndex: track.length - 1,
        startDistanceM: totalDistanceM,
        odometer: createSegmentOdometer(ec, point, totalDistanceM),
      };
      progress.push(totalDistanceM);
      committedIndex = track.length - 1;
    } else {
      current.lastT = fix.t;
      current.lastReceivedAt = fix.raw.receivedAt;
      current.pointCount++;
      const step = current.odometer.add(point);
      progress.push(step.progressM);
      recordCommit(step.commit);
    }
    segmentOpenAt = null;
    lastAccepted = refOf(fix);
    if (fix.raw.accuracy !== null) insertSorted(acceptedAccuracies, fix.raw.accuracy);
    setStatus(fix.seq, "accepted");
  };

  const relocate = () => {
    const list = candidates;
    candidates = [];
    const first = list[0];
    const openedAt = segmentOpenAt ?? Number.NEGATIVE_INFINITY;
    const from = current ? current.lastT : Math.max(lastAccepted?.t ?? first.t, openedAt);
    const straightLineM = lastAccepted ? haversineM(lastAccepted.lat, lastAccepted.lon, first.raw.lat, first.raw.lon) : null;
    if (current) closeSegment(null, "relocation");
    segmentOpen = true;
    segmentOpenAt = first.t;
    gaps.push({ from: Math.min(from, first.t), to: first.t, reason: "relocation", straightLineM });
    for (const candidate of list) accept(candidate);
  };

  const addCandidate = (fix: EngineFix) => {
    const previous = candidates[candidates.length - 1];
    if (previous && !consistent(refOf(previous), fix)) rejectCandidates();
    candidates.push(fix);
    setStatus(fix.seq, "candidate");
    if (candidates.length >= ec.relocationFixes) relocate();
  };

  /** Decision for a fix that passed validation and ordering. */
  const process = (fix: EngineFix) => {
    if (treadmill || status !== "recording") {
      setStatus(fix.seq, "paused");
      if (status === "paused") {
        pausedBuffer.push(fix);
        if (pausedBuffer.length > PAUSED_BUFFER_MAX) pausedBuffer.shift();
      }
      return;
    }
    if (recordingSince !== null && fix.t < recordingSince) {
      setStatus(fix.seq, "paused");
      return;
    }
    if (fix.raw.accuracy !== null && fix.raw.accuracy > ec.rejectAccuracyM) {
      setStatus(fix.seq, "inaccurate");
      return;
    }
    if (lastAccepted && !consistent(lastAccepted, fix)) {
      addCandidate(fix);
      return;
    }
    rejectCandidates();
    accept(fix);
  };

  const rebaseClock = () => {
    const buffered = rebaseBuffer;
    rebaseBuffer = [];
    fixClockAdjustments++;
    const shift = (lastProcessedT ?? buffered[0].t) + REBASE_SPACING_MS - buffered[0].t;
    fixClockOffset += shift;
    if (status === "recording") {
      closeSegment(null, "gap");
      openSegment(buffered[0].t + shift);
    }
    // Positions before and after the clock change cannot be compared in time
    lastAccepted = null;
    for (const fix of buffered) {
      const shifted = { ...fix, t: fix.t + shift };
      lastProcessedT = shifted.t;
      lastValid = shifted.raw;
      process(shifted);
    }
  };

  const applyFix = (record: RunFixRecord): FixStatus | null => {
    const checked = checkFix(record, ec, deviceClock.observe(record.timestamp, record.receivedAt));
    if (checked.kind !== "ok") {
      setStatus(record.seq, checked.kind);
      return checked.kind;
    }
    const fix: EngineFix = { seq: record.seq, t: checked.fix.t + fixClockOffset, raw: checked.fix.raw };
    if (status === "finished") {
      // Ignored by the run (not even counted in the quality report); still a valid position for the GPS indicator
      lastValid = fix.raw;
      statuses.set(fix.seq, "paused");
      return "paused";
    }
    if (lastProcessedT !== null && fix.t <= lastProcessedT) {
      if (fix.t === lastProcessedT) {
        setStatus(fix.seq, "duplicate");
        return "duplicate";
      }
      const lastBuffered = rebaseBuffer[rebaseBuffer.length - 1];
      if (lastBuffered && fix.t > lastBuffered.t) rebaseBuffer.push(fix);
      else if (!lastBuffered || fix.t < lastBuffered.t) rebaseBuffer = [fix];
      setStatus(fix.seq, "out_of_order");
      if (rebaseBuffer.length >= ec.relocationFixes) rebaseClock();
      return statuses.get(fix.seq) ?? null;
    }
    rebaseBuffer = [];
    lastProcessedT = fix.t;
    const startAt = timeline.startAt();
    if (startAt !== null && fix.t < startAt) {
      setStatus(fix.seq, "stale");
      return "stale";
    }
    lastValid = fix.raw;
    process(fix);
    return statuses.get(fix.seq) ?? null;
  };

  // ------------------------------------------------------------------------------------------------------------
  // Events
  // ------------------------------------------------------------------------------------------------------------

  const sinceOf = (event: RunEventRecord, previousEventAt: number | null, at: number) => {
    const since = event.data?.since;
    if (typeof since !== "number" || !Number.isFinite(since)) return at;
    return Math.min(at, Math.max(previousEventAt ?? at, timeline.corrected(since)));
  };

  /** A pause that began in the past: the points recorded after its beginning get their real active time. */
  const refreshActiveAfter = (since: number) => {
    for (let i = track.length - 1; i >= 0 && track[i].t > since; i--) track[i].activeMs = timeline.activeAt(track[i].t);
  };

  const applyEvent = (event: RunEventRecord, previousRecordAt: number | null) => {
    if (status === "finished") return;
    const previousEventAt = timeline.lastEventAt();
    const at = timeline.eventTime(event.at);
    if (at === null) return;
    switch (event.type) {
      case "start":
        if (status !== "preparing") return;
        timeline.start(at);
        status = "recording";
        recordingSince = at;
        openSegment(at);
        steps.breakReference();
        return;
      case "pause":
        if (status === "recording") {
          closeSegment(at, "pause");
          timeline.openPause(at, "manual");
          status = "paused";
          pausedBuffer.length = 0;
          steps.breakReference();
        } else if (status === "paused") {
          timeline.makePauseManual();
        }
        return;
      case "auto_pause": {
        if (status !== "recording") return;
        const since = sinceOf(event, previousEventAt, at);
        closeSegment(since, "pause");
        timeline.openPause(since, "auto");
        status = "paused";
        pausedBuffer.length = 0;
        steps.breakReference();
        refreshActiveAfter(since);
        return;
      }
      case "resume":
        if (status !== "paused") return;
        timeline.closePause(at);
        status = "recording";
        recordingSince = at;
        pausedBuffer.length = 0;
        openSegment(at);
        return;
      case "auto_resume": {
        if (status !== "paused" || timeline.currentPause()?.kind !== "auto") return;
        const since = sinceOf(event, previousEventAt, at);
        timeline.closePause(since);
        status = "recording";
        recordingSince = since;
        openSegment(since);
        const again = pausedBuffer.filter((fix) => fix.t >= since);
        pausedBuffer.length = 0;
        again.forEach(process);
        return;
      }
      case "lap":
        if (status !== "recording" && status !== "paused") return;
        if (current) recordCommit(current.odometer.flush());
        lapMarks.push({ at, distanceM: totalDistanceM, pointCount: track.length });
        return;
      case "hidden":
        if (status === "recording") {
          hiddenCount++;
          backgroundInterrupted = true;
        }
        return;
      case "restore": {
        if (status !== "recording" && status !== "paused") return;
        recovered = true;
        const seen = event.data?.lastSeenAt;
        const fallback = previousRecordAt ?? at;
        const lastSeen = typeof seen === "number" && Number.isFinite(seen) ? timeline.corrected(seen) : fallback;
        const from = Math.min(at, Math.max(lastSeen, timeline.startAt() ?? lastSeen));
        if (status === "recording") {
          closeSegment(from, "restore");
          openSegment(at);
        }
        if (at > from) gaps.push({ from, to: at, reason: "app_interrupted", straightLineM: null });
        steps.breakReference();
        return;
      }
      case "finish":
        if (status === "recording") closeSegment(at, "finish");
        else if (status === "paused") timeline.closePause(at);
        timeline.finish(at);
        status = "finished";
        if (event.data?.recovered) recovered = true;
        rejectCandidates();
        steps.breakReference();
        return;
      default:
        // visible, phase, goal_reached: informational
        return;
    }
  };

  // ------------------------------------------------------------------------------------------------------------
  // Summary (engine/summary.ts)
  // ------------------------------------------------------------------------------------------------------------

  const progressAt = (index: number) => (index <= committedIndex ? track[index].distanceM : progress[index]);

  const summary = (now: number): RunSummary =>
    buildSummary(
      {
        ec,
        treadmill,
        manualDistanceM,
        weightKg,
        stepLengthM,
        autoLapMeters,
        status,
        timeline,
        track,
        progressAt,
        altitudes,
        commits,
        closedSegments,
        current: current ? { ...current, lastCommitT: current.odometer.lastCommitT() } : null,
        gaps,
        lapMarks,
        totalDistanceM,
        statusCounts,
        acceptedAccuracies,
        stepTotals: steps.totals(),
        fixClockAdjustments,
        hiddenCount,
        backgroundInterrupted,
        recovered,
      },
      now,
    );

  return {
    apply(record) {
      if (!record || !Number.isFinite(record.seq)) return null;
      if (applied.has(record.seq)) return record.kind === "fix" ? (statuses.get(record.seq) ?? null) : null;
      applied.add(record.seq);
      const previousRecordAt = lastRecordAt;
      const time = record.kind === "fix" ? record.receivedAt : record.at;
      if (Number.isFinite(time)) lastRecordAt = lastRecordAt === null ? time : Math.max(lastRecordAt, time);
      if (record.kind === "fix") return applyFix(record);
      if (record.kind === "event") applyEvent(record, previousRecordAt);
      else if (status !== "finished") steps.sample(record, status === "recording");
      return null;
    },
    summary,
    track: () => track,
    fixStatuses: () => statuses,
    signal(now) {
      if (!lastValid) return { signal: "searching", accuracyM: null, lastFixAt: null };
      const lastFixAt = lastValid.receivedAt;
      const accuracyM = lastValid.accuracy;
      if (now - lastFixAt > ec.signalStaleMs) return { signal: "stale", accuracyM, lastFixAt };
      const accuracy = accuracyM ?? ec.defaultAccuracyM;
      const signal: GpsSignal = accuracy <= ec.goodAccuracyM ? "good" : accuracy <= ec.weakAccuracyM ? "fair" : "weak";
      return { signal, accuracyM, lastFixAt };
    },
    lastFix: () => lastValid,
    status: () => status,
    pauseKind: () => (status === "paused" ? (timeline.currentPause()?.kind ?? null) : null),
    lastRecordAt: () => lastRecordAt,
  };
}

/**
 * Recomputes a run from its whole log: sorts by seq, drops repeated seqs, folds, and returns the summary at `now`
 * (default: the finish time, else the time of the last record).
 */
export function replay(
  records: RunRecord[],
  config: RunConfig,
  options: RunEngineOptions & { now?: number } = {},
): { summary: RunSummary; track: TrackPoint[]; statuses: Map<number, FixStatus> } {
  const sorted = records.filter((record) => record && Number.isFinite(record.seq)).sort((a, b) => a.seq - b.seq);
  const engine = createRunEngine(config, options);
  let previousSeq: number | null = null;
  for (const record of sorted) {
    if (record.seq === previousSeq) continue;
    previousSeq = record.seq;
    engine.apply(record);
  }
  // Once finished, the summary no longer depends on `now` (the finish time is the end)
  const now = options.now ?? engine.lastRecordAt() ?? 0;
  return { summary: engine.summary(now), track: [...engine.track()], statuses: new Map(engine.fixStatuses()) };
}
