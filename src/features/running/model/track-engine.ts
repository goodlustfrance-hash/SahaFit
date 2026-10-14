/**
 * Run engine: folds the record log (events, GPS fixes, step samples) into a RunSummary, a trace and a status per fix.
 * The same fold runs live (record by record) and after a restart or on the server (replay), so the numbers are
 * identical everywhere. Everything is deterministic: no clock is read, `now` is always passed in.
 *
 * 1. Status: "preparing" until "start", then recording / paused / finished. pause → manual pause; auto_pause →
 *    automatic pause, only while recording; resume ends any pause; auto_resume ends ONLY an automatic pause (a
 *    manual pause is never ended automatically; a "pause" during an automatic pause makes it manual); finish ends
 *    the run and every later record is ignored (a later fix only feeds the GPS indicator, it is not even counted in
 *    the quality report). "restore" keeps the status, breaks the segment and records an "app_interrupted" gap from
 *    data.lastSeenAt; "hidden" while recording counts a background interruption.
 * 2. Time: all records are stamped with the system clock by the service, so one correction applies to all of them
 *    (engine/wall-clock.ts): a record stamped clearly earlier than the latest one means the clock was set back, and
 *    every later event, fix, step sample and `now` is shifted by the same offset (clock_adjusted). Then elapsed =
 *    (finish or now) − start; paused = union of pause intervals; active = elapsed − paused. auto_pause / auto_resume
 *    take effect at data.since, clamped between the previous event and the event. A pause starting in the past
 *    updates the active time of the points recorded after its beginning, and the valid fixes received since
 *    data.since of an auto_resume are processed again as recorded fixes: the automatic pause detector dates the
 *    restart at the last fix still at the stop, so the departure is counted from the stop point (distance, time and,
 *    when the log holds a sample of that moment, steps). At the finish, the active time of the points is capped at
 *    the active time of the run.
 * 3. Fix validation (engine/fix-input.ts): invalid (coordinates, accuracy, times), then the device timestamp is
 *    shifted by the device clock offset (a constant offset between the GPS clock and the system clock, estimated from
 *    the reception delays of VALID fixes only, robust to a single fix stamped in the future) and by the wall clock
 *    correction; then stale (cached, or older than the start), duplicate (same time as the previous processed fix),
 *    out_of_order (older). Before the start, while paused, before the resume time or after the finish → "paused".
 *    accuracy > rejectAccuracyM → "inaccurate". A reported accuracy below 3 m is used as 3 m (never trusted as perfect).
 * 4. Jumps: within a segment, a fix is a candidate when (d − accuracy allowance) / max(dt, 1 s) > maxSpeedMps from
 *    the last accepted raw point. A fix consistent with that point is accepted and pending candidates become "jump".
 *    relocationFixes mutually consistent candidates are a real displacement (tunnel exit): relocation gap, new
 *    segment from the first candidate, all of them accepted. The filter is never blocked. When the jump lies within
 *    the error reported by the point left behind (at most 3 × its accuracy) and the candidates are at least twice as
 *    accurate, that point was wrong (coarse cold-start or network position), nothing went unobserved: new segment,
 *    no gap. The first fix of a segment
 *    opened by start, resume, auto_resume or restore is not compared with the previous segment: a displacement made
 *    during a pause (a ride on a bus) is not a gap in the active time.
 * 5. Segments open at start, resume, auto_resume, restore, relocation and after a silence longer than gapMs between
 *    two accepted fixes ("signal_lost" gap). Unobserved active time at the beginning or at the end of a segment longer
 *    than gapMs (GPS lost before a pause, no fix after a start) is also a "signal_lost" gap, so that laps and calories
 *    know it. Distance is never counted across segments; the Kalman filter restarts with each segment.
 * 6. Distance: Kalman + RTS smoothing and an online line simplification that keeps corners, see engine/odometer.ts.
 *    A stop (the smoothed position stays within a radius long enough) keeps the distance of its arrival: the drift
 *    of a still phone is never counted, by a lap, a pause or the finish. TrackPoint.distanceM / activeMs are the
 *    cumulative distance and active time at that point (provisional, never decreasing, for the points of the chord
 *    not committed yet). summary.liveDistanceM adds the progress not committed yet and never decreases within a
 *    segment: it is the value of the live display, goals and interval phases.
 * 7. Laps: engine/laps.ts (automatic laps interpolated between points; manual laps at the event time, their distance
 *    interpolated between the points around the event; final lap). A lap never commits distance by itself.
 * 8. observedMs = Σ over segments of (active time of the last point − active time of the first point);
 *    unobservedMs = union of the gaps within active time. Average speed and pace use observedMs for GPS distance
 *    (with the live distance during the run: time and distance cover the same intervals) and activeMs for a manual
 *    distance. movingMs = observed time where the counted distance progresses at movingSpeedMps or more over 10 s
 *    (not the Kalman speed: noise biases it upwards). Current pace: over the last currentPaceWindowMs of the current
 *    segment (live distance), null when too short, too slow, not recording or when the last fix is older than gapMs.
 * 9. Treadmill: fixes are "paused"; distance = manual distance, else steps × step length, else 0.
 * 10. Calories (calories.ts): committed chords priced by windows of at least 30 s or 100 m of one segment (and the
 *    uncounted tail of each segment at standing MET); active time without observation is not estimated → "partial".
 *    Treadmill: one interval.
 * 11. Steps: engine/steps.ts, told of every pause, restart and finish (the reference of the phone's pedometer may be
 *    carried across an automatic pause); 12. Elevation: engine/metrics.ts; 13. Quality flags; 14. Signal indicator
 *    from the last valid fix only (age and accuracy), independent of the run status.
 * This file holds the fold (state changes); the summary is assembled from that state in engine/summary.ts.
 * Nothing is logged: coordinates, weight and personal data never leave this module.
 */
import { haversineM } from "./geo";
import { createWallClock } from "./engine/wall-clock";
import { createTimeline } from "./engine/timeline";
import { buildSummary } from "./engine/summary";
import { createStepCounter } from "./engine/steps";
import { createSegmentOdometer } from "./engine/odometer";
import { insertSorted } from "./engine/metrics";
import { ACCURACY_FLOOR_M, checkFix, createClockOffsetEstimator, effectiveAccuracy, isValidFix } from "./engine/fix-input";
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
  /** Cheap enough to call every second (linear in the number of accepted points, no sorting). `now`: Date.now(). */
  summary(now: number): RunSummary;
  /**
   * Accepted points, append-only. The points of the chord not committed yet carry a provisional distanceM, final once
   * the chord is committed (at most a few tens of metres later), an automatic pause starting in the past updates the
   * activeMs of the points recorded after its beginning, and the finish caps activeMs at the active time of the run;
   * nothing else changes once appended.
   */
  track(): readonly TrackPoint[];
  /** seq → current status (candidates are resolved as "accepted" or "jump"). */
  fixStatuses(): ReadonlyMap<number, FixStatus>;
  /** `now`: Date.now(). lastFixAt is on the same clock as `now` (corrected like the records). */
  signal(now: number): { signal: GpsSignal; accuracyM: number | null; lastFixAt: number | null };
  /** Last valid fix (any status except invalid, duplicate, out_of_order and stale). */
  lastFix(): RawFix | null;
  /** "preparing" until "start", then recording / paused / finished. */
  status(): RunStatus;
  pauseKind(): PauseKind | null;
  /**
   * Latest time carried by an applied record (event time, fix reception time, step sample time), expressed on the
   * current system clock: after a set-back of the clock, the latest record is still the latest.
   */
  lastRecordAt(): number | null;
}

export interface RunEngineOptions {
  engineConfig?: EngineConfig;
  manualDistanceM?: number | null;
}

interface EngineFix {
  seq: number;
  /** Engine time: normalized device time on the corrected clock. */
  t: number;
  /** Corrected reception time. */
  receivedAt: number;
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
/** A relocation within this many times the accuracy of the point left behind is explained by that point's error... */
const RELOCATION_EXPLAINED_ACCURACY_FACTOR = 3;
/** ...when the candidates are at least this many times more accurate than it. */
const RELOCATION_EXPLAINED_GAIN = 2;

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

  const clock = createWallClock();
  const timeline = createTimeline();
  const steps = createStepCounter();
  let status: RunStatus = "preparing";
  const applied = new Set<number>();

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
  const altitudes: Array<number | null> = [];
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
  const deviceClock = createClockOffsetEstimator();
  let lastValid: RawFix | null = null;
  /** Corrected reception time of lastValid. */
  let lastValidAt: number | null = null;
  const pausedBuffer: EngineFix[] = [];
  const acceptedAccuracies: number[] = [];
  let hiddenCount = 0;
  let backgroundInterrupted = false;
  let recovered = false;

  // ------------------------------------------------------------------------------------------------------------
  // Segments
  // ------------------------------------------------------------------------------------------------------------

  const recordCommits = (list: readonly Commit[]) => {
    for (const commit of list) commits.push(commit);
    if (current) totalDistanceM = current.odometer.totalM();
  };

  const rejectCandidates = () => {
    for (const candidate of candidates) setStatus(candidate.seq, "jump");
    candidates = [];
  };

  /** A new segment: its first fix is its anchor, never compared with a point of an earlier segment. */
  const openSegment = (at: number) => {
    if (treadmill) return;
    segmentOpen = true;
    segmentOpenAt = at;
    lastAccepted = null;
  };

  /** Closes the current segment. With `closeAt`, unobserved time before it longer than gapMs becomes a gap. */
  const closeSegment = (closeAt: number | null, reason: SegmentEndReason) => {
    rejectCandidates();
    if (current) {
      recordCommits(current.odometer.flush());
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
    const allowance = effectiveAccuracy(from.accuracy, ec) + effectiveAccuracy(fix.raw.accuracy, ec);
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
        lastReceivedAt: fix.receivedAt,
        pointCount: 1,
        firstPointIndex: track.length - 1,
        startDistanceM: totalDistanceM,
        odometer: createSegmentOdometer(ec, point, totalDistanceM),
      };
    } else {
      current.lastT = fix.t;
      current.lastReceivedAt = fix.receivedAt;
      current.pointCount++;
      recordCommits(current.odometer.add(point).commits);
    }
    segmentOpenAt = null;
    lastAccepted = refOf(fix);
    if (fix.raw.accuracy !== null) insertSorted(acceptedAccuracies, Math.max(fix.raw.accuracy, ACCURACY_FLOOR_M));
    setStatus(fix.seq, "accepted");
  };

  const relocate = () => {
    const list = candidates;
    candidates = [];
    const first = list[0];
    if (current) {
      // The jump happened inside an open segment: the time in between was not observed, unless the point left behind
      // was itself wrong (a coarse position that accurate fixes contradict within its own reported error)
      const from = current.lastT;
      const straightLineM = lastAccepted ? haversineM(lastAccepted.lat, lastAccepted.lon, first.raw.lat, first.raw.lon) : null;
      const leftAccuracy = lastAccepted ? effectiveAccuracy(lastAccepted.accuracy, ec) : 0;
      const candidateAccuracy = Math.max(...list.map((candidate) => effectiveAccuracy(candidate.raw.accuracy, ec)));
      const explained =
        straightLineM !== null &&
        straightLineM <= RELOCATION_EXPLAINED_ACCURACY_FACTOR * leftAccuracy &&
        candidateAccuracy * RELOCATION_EXPLAINED_GAIN <= leftAccuracy;
      closeSegment(null, "relocation");
      if (!explained) gaps.push({ from: Math.min(from, first.t), to: first.t, reason: "relocation", straightLineM });
    }
    segmentOpen = true;
    segmentOpenAt = first.t;
    lastAccepted = null;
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

  const applyFix = (record: RunFixRecord): FixStatus | null => {
    const stamp = Number.isFinite(record.receivedAt) ? clock.stamp(record.receivedAt, "fix") : null;
    // The system clock moved: the reception delays measured before are not comparable any more
    if (stamp?.setBack) deviceClock.reset();
    if (!stamp || !isValidFix(record)) {
      setStatus(record.seq, "invalid");
      return "invalid";
    }
    const checked = checkFix(record, ec, deviceClock.observe(record.timestamp, record.receivedAt));
    if (checked.kind !== "ok") {
      setStatus(record.seq, checked.kind);
      return checked.kind;
    }
    const fix: EngineFix = { seq: record.seq, t: checked.fix.t + clock.offset(), receivedAt: stamp.t, raw: checked.fix.raw };
    if (lastProcessedT !== null && fix.t <= lastProcessedT) {
      const kind: FixStatus = fix.t === lastProcessedT ? "duplicate" : "out_of_order";
      setStatus(fix.seq, kind);
      return kind;
    }
    lastProcessedT = fix.t;
    const startAt = timeline.startAt();
    if (startAt !== null && fix.t < startAt) {
      setStatus(fix.seq, "stale");
      return "stale";
    }
    lastValid = fix.raw;
    lastValidAt = fix.receivedAt;
    process(fix);
    return statuses.get(fix.seq) ?? null;
  };

  /** After the finish nothing changes in the run: a valid fix only feeds the GPS indicator. */
  const applyAfterFinish = (record: RunRecord): FixStatus | null => {
    clock.note(record.kind === "fix" ? record.receivedAt : record.at);
    if (record.kind !== "fix") return null;
    const checked = checkFix(record, ec, 0);
    if (checked.kind === "ok") {
      lastValid = checked.fix.raw;
      lastValidAt = clock.corrected(record.receivedAt);
    }
    statuses.set(record.seq, "paused");
    return "paused";
  };

  // ------------------------------------------------------------------------------------------------------------
  // Events
  // ------------------------------------------------------------------------------------------------------------

  const sinceOf = (event: RunEventRecord, previousEventAt: number | null, at: number) => {
    const since = event.data?.since;
    if (typeof since !== "number" || !Number.isFinite(since)) return at;
    return Math.min(at, Math.max(previousEventAt ?? at, clock.corrected(since)));
  };

  /** A pause that began in the past: the points recorded after its beginning get their real active time. */
  const refreshActiveAfter = (since: number) => {
    for (let i = track.length - 1; i >= 0 && track[i].t > since; i--) track[i].activeMs = timeline.activeAt(track[i].t);
  };

  const applyEvent = (event: RunEventRecord) => {
    const previousRecordAt = clock.latest();
    const previousEventAt = timeline.lastEventAt();
    const stamp = clock.stamp(event.at, "event");
    if (stamp?.setBack) deviceClock.reset();
    const at = timeline.eventTime(stamp ? stamp.t : Number.NaN);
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
          steps.pauseAt(at, "manual");
        } else if (status === "paused") {
          timeline.makePauseManual();
          // A manual pause carries no step reference (engine/steps.ts)
          steps.breakReference();
        }
        return;
      case "auto_pause": {
        if (status !== "recording") return;
        const since = sinceOf(event, previousEventAt, at);
        closeSegment(since, "pause");
        timeline.openPause(since, "auto");
        status = "paused";
        pausedBuffer.length = 0;
        steps.pauseAt(since, "auto");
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
        steps.resumeAt(at, "manual");
        return;
      case "auto_resume": {
        if (status !== "paused" || timeline.currentPause()?.kind !== "auto") return;
        const since = sinceOf(event, previousEventAt, at);
        timeline.closePause(since);
        status = "recording";
        recordingSince = since;
        openSegment(since);
        steps.resumeAt(since, "auto");
        const again = pausedBuffer.filter((fix) => fix.t >= since);
        pausedBuffer.length = 0;
        again.forEach(process);
        return;
      }
      case "lap":
        // The distance of the lap is interpolated at its time when the summary is built: nothing is committed here
        if (status === "recording" || status === "paused") lapMarks.push({ at });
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
        const lastSeen = typeof seen === "number" && Number.isFinite(seen) ? clock.corrected(seen) : fallback;
        const from = Math.min(at, Math.max(lastSeen, timeline.startAt() ?? lastSeen));
        if (status === "recording") {
          closeSegment(from, "restore");
          openSegment(at);
          // Like a resume: a fix timed inside the interruption (cached position, delivery delay) is not recorded
          recordingSince = at;
        }
        if (at > from) gaps.push({ from, to: at, reason: "app_interrupted", straightLineM: null });
        steps.breakReference();
        return;
      }
      case "finish": {
        if (status === "recording") closeSegment(at, "finish");
        else if (status === "paused") timeline.closePause(at);
        timeline.finish(at);
        status = "finished";
        if (event.data?.recovered) recovered = true;
        rejectCandidates();
        steps.finishAt(at);
        // No point lies after the end of the active time (a fix stamped after the finish, a clock change)
        const cap = timeline.activeAt(at);
        for (let i = track.length - 1; i >= 0 && track[i].activeMs > cap; i--) track[i].activeMs = cap;
        return;
      }
      default:
        // visible, phase, goal_reached: informational
        return;
    }
  };

  // ------------------------------------------------------------------------------------------------------------
  // Summary (engine/summary.ts)
  // ------------------------------------------------------------------------------------------------------------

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
        clock,
        track,
        altitudes,
        commits,
        closedSegments,
        current: current ? { ...current, lastCommitT: current.odometer.lastCommitT(), pendingM: current.odometer.pendingM() } : null,
        gaps,
        lapMarks,
        totalDistanceM,
        statusCounts,
        acceptedAccuracies,
        stepTotals: steps.totals(),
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
      if (status === "finished") return applyAfterFinish(record);
      if (record.kind === "fix") return applyFix(record);
      if (record.kind === "event") {
        applyEvent(record);
      } else {
        clock.note(record.at);
        steps.sample({ ...record, at: clock.corrected(record.at) }, status === "recording");
      }
      return null;
    },
    summary,
    track: () => track,
    fixStatuses: () => statuses,
    signal(now) {
      if (!lastValid || lastValidAt === null) return { signal: "searching", accuracyM: null, lastFixAt: null };
      const lastFixAt = lastValidAt - clock.offset();
      const accuracyM = lastValid.accuracy;
      if (clock.corrected(now) - lastValidAt > ec.signalStaleMs) return { signal: "stale", accuracyM, lastFixAt };
      const accuracy = effectiveAccuracy(accuracyM, ec);
      const signal: GpsSignal = accuracy <= ec.goodAccuracyM ? "good" : accuracy <= ec.weakAccuracyM ? "fair" : "weak";
      return { signal, accuracyM, lastFixAt };
    },
    lastFix: () => lastValid,
    status: () => status,
    pauseKind: () => (status === "paused" ? (timeline.currentPause()?.kind ?? null) : null),
    lastRecordAt() {
      const latest = clock.latest();
      return latest === null ? null : latest - clock.offset();
    },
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
