import { replay } from "../model/track-engine";
import { toStorableText } from "./run-sync.schema";

import type { FixStatus, RunEventData, RunEventRecord, RunFixRecord, RunRecord, RunSessionHeader, RunStepRecord } from "../model/types";
import type { RunEventPayload, RunFixTuple, RunSessionPayload, RunStepTuple } from "./run-sync.schema";

/**
 * Builds the upload of one finished run from its local header and log.
 *
 * - The summary is recomputed with replay() (the same fold as during the run), never taken from the cached header.
 * - Records are ordered by seq and deduplicated by seq (first copy kept), as the engine does.
 * - Each fix carries its final engine status and, when accepted, its segment index.
 * - Title and note lose the characters PostgreSQL cannot store (U+0000, unpaired surrogates).
 * - Values that JSON cannot carry are never invented: an optional value that is not a finite number in its valid
 *   range becomes null ("not reported"); a record whose required values are not finite (or whose coordinates are
 *   out of range) cannot be represented and is left out. The engine already counted such fixes as "invalid".
 */

export class RunSyncBuildError extends Error {
  readonly code: "not_finished" | "not_started";

  constructor(code: "not_finished" | "not_started", message: string) {
    super(message);
    this.name = "RunSyncBuildError";
    this.code = code;
  }
}

const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const MAX_EPOCH_MS = 8.64e15;
const isEpochMs = (value: unknown): value is number => isFiniteNumber(value) && value >= 0 && value <= MAX_EPOCH_MS;

const finiteOrNull = (value: number | null | undefined): number | null => (isFiniteNumber(value) ? value : null);
const nonNegativeOrNull = (value: number | null | undefined): number | null => (isFiniteNumber(value) && value >= 0 ? value : null);
const headingOrNull = (value: number | null | undefined): number | null =>
  isFiniteNumber(value) && value >= 0 && value <= 360 ? value : null;

/** Sorted by seq; the first record of a seq wins (a seq is written once, later copies are replays). */
export function orderRecords(records: readonly RunRecord[]): RunRecord[] {
  const seen = new Set<number>();
  const ordered: RunRecord[] = [];
  for (const record of [...records].sort((a, b) => a.seq - b.seq)) {
    if (seen.has(record.seq)) continue;
    seen.add(record.seq);
    ordered.push(record);
  }
  return ordered;
}

/** A fix the engine did not classify can only come after the finish: valid position, never counted. */
const UNCLASSIFIED_FIX_STATUS: FixStatus = "paused";

export function toFixTuple(fix: RunFixRecord, status: FixStatus, segment: number | null): RunFixTuple | null {
  if (!isEpochMs(fix.timestamp) || !isEpochMs(fix.receivedAt)) return null;
  if (!isFiniteNumber(fix.lat) || !isFiniteNumber(fix.lon) || Math.abs(fix.lat) > 90 || Math.abs(fix.lon) > 180) return null;
  // Like the engine, a missing accuracy (null or undefined) means "not reported"; a negative or non finite one is invalid
  const accuracy = fix.accuracy ?? null;
  if (accuracy !== null && !(isFiniteNumber(accuracy) && accuracy >= 0)) return null;
  return [
    fix.seq,
    fix.timestamp,
    fix.receivedAt,
    fix.lat,
    fix.lon,
    accuracy,
    finiteOrNull(fix.altitude),
    nonNegativeOrNull(fix.altitudeAccuracy),
    nonNegativeOrNull(fix.speed),
    headingOrNull(fix.heading),
    status,
    segment,
  ];
}

function cleanEventData(data: RunEventData | undefined): RunEventData | undefined {
  if (!data || typeof data !== "object") return undefined;
  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if (typeof value === "number" && !Number.isFinite(value)) continue;
    copy[key] = value;
  }
  return Object.keys(copy).length > 0 ? (copy as RunEventData) : undefined;
}

export function toEventPayload(event: RunEventRecord): RunEventPayload | null {
  if (!isEpochMs(event.at)) return null;
  const data = cleanEventData(event.data);
  return data ? { seq: event.seq, type: event.type, at: event.at, data } : { seq: event.seq, type: event.type, at: event.at };
}

export function toStepTuple(sample: RunStepRecord): RunStepTuple | null {
  if (!isEpochMs(sample.at) || !isFiniteNumber(sample.total) || sample.total < 0) return null;
  return [sample.seq, sample.at, sample.total, sample.source, sample.baseline === true];
}

/** Title and note as stored: U+0000 (from a paste) and unpaired surrogates would make the run impossible to store. */
const cleanText = (value: string | null): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = toStorableText(value).trim();
  return trimmed.length > 0 ? trimmed : null;
};

export function buildSyncPayload(header: RunSessionHeader, records: RunRecord[]): RunSessionPayload {
  if (header.status !== "finished") {
    throw new RunSyncBuildError("not_finished", "Only a finished run can be uploaded");
  }
  const ordered = orderRecords(records);
  const { summary, track, statuses } = replay(ordered, header.config, { manualDistanceM: header.manualDistanceM });
  if (summary.status !== "finished") {
    // The header says finished but the log has no finish event: never upload a run the engine sees as running
    throw new RunSyncBuildError("not_finished", "The run log has no finish event");
  }
  if (summary.startedAt === null) {
    // A log without a start event has no time base: refuse it explicitly rather than send a payload the server rejects
    throw new RunSyncBuildError("not_started", "The run log has no start event");
  }

  const segmentBySeq = new Map<number, number>();
  for (const point of track) segmentBySeq.set(point.seq, point.segment);

  const events: RunEventPayload[] = [];
  const fixes: RunFixTuple[] = [];
  const steps: RunStepTuple[] = [];
  for (const record of ordered) {
    if (record.kind === "event") {
      const event = toEventPayload(record);
      if (event) events.push(event);
    } else if (record.kind === "fix") {
      const status = statuses.get(record.seq) ?? UNCLASSIFIED_FIX_STATUS;
      const tuple = toFixTuple(record, status, segmentBySeq.get(record.seq) ?? null);
      if (tuple) fixes.push(tuple);
    } else if (record.kind === "steps") {
      const sample = toStepTuple(record);
      if (sample) steps.push(sample);
    }
  }

  return {
    id: header.id,
    revision: header.revision,
    mode: header.config.mode,
    status: "finished",
    title: cleanText(header.title),
    note: cleanText(header.note),
    feeling: header.feeling,
    config: header.config,
    summary,
    manualDistanceM: header.manualDistanceM,
    algorithmVersion: summary.algorithmVersion,
    clientCreatedAt: header.createdAt,
    clientUpdatedAt: header.updatedAt,
    events,
    fixes,
    steps,
  };
}
