import { Prisma } from "@prisma/client";

import { RUN_SYNC_LIMITS } from "../sync/run-sync.schema";

import type { ParsedRunSessionPayload, RunEventPayload, RunFixTuple, RunStepTuple } from "../sync/run-sync.schema";

/**
 * Pure decisions and column mapping of the running API (no database access, unit-tested).
 *
 * Ownership: the signed-in user id is the only owner. A run id that belongs to another account is answered
 * "not_found" and never read nor modified. A deleted run stays as a tombstone and wins over any later upload.
 */

export interface ExistingRunSession {
  userId: string;
  revision: number;
  deletedAt: Date | null;
  clientUpdatedAt: Date;
}

export type UpsertDecision = "create" | "update" | "unchanged" | "deleted" | "not_found";

export function decideUpsert(existing: ExistingRunSession | null, userId: string, incoming: { revision: number }): UpsertDecision {
  if (!existing) return "create";
  if (existing.userId !== userId) return "not_found";
  // Tombstone wins: an old copy never resurrects a deleted run
  if (existing.deletedAt) return "deleted";
  // Equal: idempotent replay of the same upload. Lower: an older copy.
  if (incoming.revision <= existing.revision) return "unchanged";
  return "update";
}

export type DeleteDecision = "create_tombstone" | "tombstone" | "already_deleted" | "not_found";

export function decideDelete(
  existing: Pick<ExistingRunSession, "userId" | "revision" | "deletedAt"> | null,
  userId: string,
): DeleteDecision {
  // Without a row, a later upload of an old copy would create the run again: store a tombstone
  if (!existing) return "create_tombstone";
  if (existing.userId !== userId) return "not_found";
  if (existing.deletedAt) return "already_deleted";
  return "tombstone";
}

/** Revision stored with a tombstone: always above what the server had, and at least what the client sent. */
export function tombstoneRevision(existingRevision: number | null, incomingRevision: number): number {
  return Math.max(existingRevision === null ? 0 : existingRevision + 1, incomingRevision);
}

const toDate = (ms: number) => new Date(ms);
/** INTEGER columns take whole milliseconds; the exact values stay in the summary JSON. */
const toInt = (value: number) => Math.round(value);
const toIntOrNull = (value: number | null) => (value === null ? null : Math.round(value));

/** Columns of a run_sessions row (without id, userId and deletedAt) from a validated payload. */
export function sessionColumns(payload: ParsedRunSessionPayload) {
  const { summary } = payload;
  return {
    revision: payload.revision,
    mode: payload.mode,
    status: payload.status,
    title: payload.title,
    note: payload.note,
    feeling: payload.feeling,
    startedAt: toDate(summary.startedAt),
    endedAt: summary.endedAt === null ? null : toDate(summary.endedAt),
    elapsedMs: toInt(summary.elapsedMs),
    activeMs: toInt(summary.activeMs),
    observedMs: toInt(summary.observedMs),
    movingMs: toIntOrNull(summary.movingMs),
    distanceM: summary.distanceM,
    distanceSource: summary.distanceSource,
    avgPaceSecPerKm: summary.avgPaceSecPerKm,
    activeKcal: summary.calories.activeKcal,
    calorieStatus: summary.calories.status,
    weightKg: summary.calories.weightKg,
    steps: toIntOrNull(summary.steps.count),
    stepSource: summary.steps.source,
    algorithmVersion: payload.algorithmVersion,
    manualDistanceM: payload.manualDistanceM,
    config: payload.config as Prisma.InputJsonValue,
    summary: summary as Prisma.InputJsonValue,
    stepSamples: payload.steps as Prisma.InputJsonValue,
    clientCreatedAt: toDate(payload.clientCreatedAt),
    clientUpdatedAt: toDate(payload.clientUpdatedAt),
  } satisfies Omit<Prisma.RunSessionUncheckedCreateInput, "id" | "userId">;
}

/**
 * Columns of a tombstone (without revision): every personal value is emptied and the dates are replaced by the
 * deletion time, so that the row only tells that this id existed and was deleted.
 */
export function tombstoneColumns(now: Date) {
  return {
    deletedAt: now,
    mode: "free",
    status: "deleted",
    title: null,
    note: null,
    feeling: null,
    startedAt: now,
    endedAt: null,
    elapsedMs: 0,
    activeMs: 0,
    observedMs: 0,
    movingMs: null,
    distanceM: 0,
    distanceSource: "none",
    avgPaceSecPerKm: null,
    activeKcal: null,
    calorieStatus: "unavailable",
    weightKg: null,
    steps: null,
    stepSource: "none",
    algorithmVersion: "",
    manualDistanceM: null,
    config: {},
    summary: {},
    stepSamples: Prisma.DbNull,
    clientCreatedAt: now,
    clientUpdatedAt: now,
  } satisfies Omit<Prisma.RunSessionUncheckedCreateInput, "id" | "userId" | "revision">;
}

export function eventRows(sessionId: string, events: readonly RunEventPayload[]) {
  return events.map(
    (event) =>
      ({
        sessionId,
        seq: event.seq,
        type: event.type,
        at: toDate(event.at),
        ...(event.data === undefined ? {} : { data: event.data as Prisma.InputJsonValue }),
      }) satisfies Prisma.RunSessionEventCreateManyInput,
  );
}

/** Fixes in seq order, cut in chunks of `size` tuples (chunkIndex from 0). */
export function chunkFixes(sessionId: string, fixes: readonly RunFixTuple[], size: number = RUN_SYNC_LIMITS.fixesPerChunk) {
  const ordered = [...fixes].sort((a, b) => a[0] - b[0]);
  const rows: Prisma.RunTrackChunkCreateManyInput[] = [];
  for (let start = 0, chunkIndex = 0; start < ordered.length; start += size, chunkIndex++) {
    const points = ordered.slice(start, start + size);
    rows.push({ sessionId, chunkIndex, pointCount: points.length, points: points as Prisma.InputJsonValue });
  }
  return rows;
}

/** Reassembles the fixes of a session from its chunks (any order in, seq order out). */
export function joinChunks(chunks: ReadonlyArray<{ chunkIndex: number; points: Prisma.JsonValue }>): RunFixTuple[] {
  const fixes: RunFixTuple[] = [];
  for (const chunk of [...chunks].sort((a, b) => a.chunkIndex - b.chunkIndex)) {
    if (Array.isArray(chunk.points)) fixes.push(...(chunk.points as unknown as RunFixTuple[]));
  }
  return fixes.sort((a, b) => a[0] - b[0]);
}

export function stepSamplesFromJson(value: Prisma.JsonValue | null): RunStepTuple[] {
  return Array.isArray(value) ? (value as unknown as RunStepTuple[]) : [];
}
