import { Prisma } from "@prisma/client";

import { describeIssues, runSessionPayloadSchema } from "../sync/run-sync.schema";
import {
  chunkFixes,
  decideDelete,
  decideUpsert,
  eventRows,
  joinChunks,
  sessionColumns,
  stepSamplesFromJson,
  tombstoneColumns,
  tombstoneRevision,
} from "./run-session-rules";

import type { PrismaClient } from "@prisma/client";
import type {
  ParsedRunSessionPayload,
  RunEventPayload,
  RunFixTuple,
  RunStepTuple,
  RunSyncDeletion,
  RunSyncEnvelope,
  RunSyncResult,
} from "../sync/run-sync.schema";
import type { RunMode } from "../model/types";

export { decideDelete, decideUpsert } from "./run-session-rules";
export type { DeleteDecision, ExistingRunSession, UpsertDecision } from "./run-session-rules";

/**
 * Database side of the running API. Every function takes the signed-in user id as the only owner: ids coming
 * from a request body never grant access. Nothing here logs payloads, coordinates or personal values.
 *
 * Writes of one session are atomic (one transaction). Concurrent uploads of the same run are resolved with a
 * conditional update on the revision read before (optimistic concurrency) and a new decision when it changed.
 */

export type RunSessionsDb = Pick<PrismaClient, "$transaction" | "runSession" | "runSessionEvent" | "runTrackChunk">;
type RunSessionsTx = Pick<Prisma.TransactionClient, "runSession" | "runSessionEvent" | "runTrackChunk">;

/** Large runs write ~50 chunk rows and thousands of events: allow more than the 5 s default. */
const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;
const MAX_ATTEMPTS = 3;
export const RUN_LIST_LIMIT = 500;

class ConcurrentChangeError extends Error {
  constructor() {
    super("The run session changed during the write");
    this.name = "ConcurrentChangeError";
  }
}

const isUniqueViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

async function writeLog(tx: RunSessionsTx, sessionId: string, payload: ParsedRunSessionPayload) {
  const events = eventRows(sessionId, payload.events);
  if (events.length > 0) await tx.runSessionEvent.createMany({ data: events });
  const chunks = chunkFixes(sessionId, payload.fixes);
  if (chunks.length > 0) await tx.runTrackChunk.createMany({ data: chunks });
}

async function clearLog(tx: RunSessionsTx, sessionId: string) {
  await tx.runSessionEvent.deleteMany({ where: { sessionId } });
  await tx.runTrackChunk.deleteMany({ where: { sessionId } });
}

/** Creates or updates one validated session for `userId` (see decideUpsert for the rules). */
export async function upsertRunSession(db: RunSessionsDb, userId: string, payload: ParsedRunSessionPayload): Promise<RunSyncResult> {
  const base = { id: payload.id, kind: "session" as const };
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const existing = await db.runSession.findUnique({
      where: { id: payload.id },
      select: { userId: true, revision: true, deletedAt: true, clientUpdatedAt: true },
    });
    const decision = decideUpsert(existing, userId, payload);
    if (decision === "not_found") return { ...base, status: "not_found", revision: null };
    if (existing && decision !== "update") {
      return { ...base, status: decision === "deleted" ? "deleted" : "unchanged", revision: existing.revision };
    }

    try {
      if (!existing) {
        await db.$transaction(async (tx) => {
          await tx.runSession.create({ data: { id: payload.id, userId, deletedAt: null, ...sessionColumns(payload) } });
          await writeLog(tx, payload.id, payload);
        }, TX_OPTIONS);
      } else {
        const expectedRevision = existing.revision;
        await db.$transaction(async (tx) => {
          const { count } = await tx.runSession.updateMany({
            where: { id: payload.id, userId, revision: expectedRevision, deletedAt: null },
            data: sessionColumns(payload),
          });
          if (count !== 1) throw new ConcurrentChangeError();
          await clearLog(tx, payload.id);
          await writeLog(tx, payload.id, payload);
        }, TX_OPTIONS);
      }
      return { ...base, status: "ok", revision: payload.revision };
    } catch (error) {
      // Someone else created or changed the run in between: decide again from what is stored now
      if (error instanceof ConcurrentChangeError || isUniqueViolation(error)) continue;
      throw error;
    }
  }
  throw new ConcurrentChangeError();
}

/** Deletes one run of `userId` (tombstone), or stores a tombstone for an id the server has never seen. */
export async function deleteRunSession(db: RunSessionsDb, userId: string, deletion: RunSyncDeletion, now: Date): Promise<RunSyncResult> {
  const base = { id: deletion.id, kind: "deletion" as const };
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const existing = await db.runSession.findUnique({
      where: { id: deletion.id },
      select: { userId: true, revision: true, deletedAt: true },
    });
    const decision = decideDelete(existing, userId);
    if (decision === "not_found") return { ...base, status: "not_found", revision: null };

    try {
      if (!existing) {
        const revision = tombstoneRevision(null, deletion.revision);
        await db.runSession.create({ data: { id: deletion.id, userId, revision, ...tombstoneColumns(now) } });
        return { ...base, status: "ok", revision };
      }
      if (decision === "already_deleted") return { ...base, status: "unchanged", revision: existing.revision };
      const expectedRevision = existing.revision;
      const revision = tombstoneRevision(expectedRevision, deletion.revision);
      await db.$transaction(async (tx) => {
        const { count } = await tx.runSession.updateMany({
          where: { id: deletion.id, userId, revision: expectedRevision, deletedAt: null },
          data: { revision, ...tombstoneColumns(now) },
        });
        if (count !== 1) throw new ConcurrentChangeError();
        await clearLog(tx, deletion.id);
      }, TX_OPTIONS);
      return { ...base, status: "ok", revision };
    } catch (error) {
      if (error instanceof ConcurrentChangeError || isUniqueViolation(error)) continue;
      throw error;
    }
  }
  throw new ConcurrentChangeError();
}

/**
 * Applies a sync request: each session is validated on its own (an invalid one gets "invalid" with the paths
 * of its issues, never their values), then sessions are written before deletions, one at a time.
 */
export async function applySyncRequest(
  db: RunSessionsDb,
  userId: string,
  envelope: { sessions: ReadonlyArray<Pick<RunSyncEnvelope["sessions"][number], "id" | "revision">>; deletions: readonly RunSyncDeletion[] },
  now: Date,
): Promise<RunSyncResult[]> {
  const results: RunSyncResult[] = [];
  for (const raw of envelope.sessions) {
    const parsed = runSessionPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      results.push({ id: raw.id, kind: "session", status: "invalid", revision: raw.revision, issues: describeIssues(parsed.error) });
      continue;
    }
    results.push(await upsertRunSession(db, userId, parsed.data));
  }
  for (const deletion of envelope.deletions) {
    results.push(await deleteRunSession(db, userId, deletion, now));
  }
  return results;
}

// ---------------------------------------------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------------------------------------------

export interface RunSessionFilters {
  /** Inclusive lower bound of startedAt (ms). */
  from?: number | null;
  /** Exclusive upper bound of startedAt (ms). */
  to?: number | null;
  mode?: RunMode | null;
}

const LIST_SELECT = {
  id: true,
  revision: true,
  mode: true,
  status: true,
  title: true,
  feeling: true,
  startedAt: true,
  endedAt: true,
  elapsedMs: true,
  activeMs: true,
  observedMs: true,
  movingMs: true,
  distanceM: true,
  distanceSource: true,
  avgPaceSecPerKm: true,
  activeKcal: true,
  calorieStatus: true,
  steps: true,
  stepSource: true,
  algorithmVersion: true,
  clientUpdatedAt: true,
  updatedAt: true,
} satisfies Prisma.RunSessionSelect;

type ListRow = Prisma.RunSessionGetPayload<{ select: typeof LIST_SELECT }>;

/** One run in a history list (dates in ms since the epoch, like on the device). */
export interface RunSessionListItem extends Omit<ListRow, "startedAt" | "endedAt" | "clientUpdatedAt" | "updatedAt"> {
  startedAt: number;
  endedAt: number | null;
  clientUpdatedAt: number;
  updatedAt: number;
}

const toListItem = (row: ListRow): RunSessionListItem => ({
  ...row,
  startedAt: row.startedAt.getTime(),
  endedAt: row.endedAt ? row.endedAt.getTime() : null,
  clientUpdatedAt: row.clientUpdatedAt.getTime(),
  updatedAt: row.updatedAt.getTime(),
});

/** Runs of `userId` that are not deleted, newest first, at most 500. */
export async function listRunSessions(db: RunSessionsDb, userId: string, filters: RunSessionFilters = {}): Promise<RunSessionListItem[]> {
  const startedAt: Prisma.DateTimeFilter = {};
  if (filters.from !== null && filters.from !== undefined) startedAt.gte = new Date(filters.from);
  if (filters.to !== null && filters.to !== undefined) startedAt.lt = new Date(filters.to);
  const rows = await db.runSession.findMany({
    where: {
      userId,
      deletedAt: null,
      ...(Object.keys(startedAt).length > 0 ? { startedAt } : {}),
      ...(filters.mode ? { mode: filters.mode } : {}),
    },
    orderBy: [{ startedAt: "desc" }, { id: "asc" }],
    take: RUN_LIST_LIMIT,
    select: LIST_SELECT,
  });
  return rows.map(toListItem);
}

/** A stored run with its log, in the upload format (plus server timestamps). */
export interface RunSessionDetail {
  id: string;
  revision: number;
  mode: string;
  status: string;
  title: string | null;
  note: string | null;
  feeling: number | null;
  startedAt: number;
  endedAt: number | null;
  config: Prisma.JsonValue;
  summary: Prisma.JsonValue;
  manualDistanceM: number | null;
  algorithmVersion: string;
  clientCreatedAt: number;
  clientUpdatedAt: number;
  createdAt: number;
  updatedAt: number;
  events: RunEventPayload[];
  fixes: RunFixTuple[];
  steps: RunStepTuple[];
}

/** The run with its events and fixes (reassembled from chunks); null when missing, deleted or not owned. */
export async function getRunSessionDetail(db: RunSessionsDb, userId: string, id: string): Promise<RunSessionDetail | null> {
  const row = await db.runSession.findFirst({ where: { id, userId, deletedAt: null } });
  if (!row) return null;
  const [events, chunks] = await Promise.all([
    db.runSessionEvent.findMany({ where: { sessionId: id }, orderBy: { seq: "asc" } }),
    db.runTrackChunk.findMany({ where: { sessionId: id }, orderBy: { chunkIndex: "asc" } }),
  ]);
  return {
    id: row.id,
    revision: row.revision,
    mode: row.mode,
    status: row.status,
    title: row.title,
    note: row.note,
    feeling: row.feeling,
    startedAt: row.startedAt.getTime(),
    endedAt: row.endedAt ? row.endedAt.getTime() : null,
    config: row.config,
    summary: row.summary,
    manualDistanceM: row.manualDistanceM,
    algorithmVersion: row.algorithmVersion,
    clientCreatedAt: row.clientCreatedAt.getTime(),
    clientUpdatedAt: row.clientUpdatedAt.getTime(),
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
    events: events.map((event) => ({
      seq: event.seq,
      type: event.type as RunEventPayload["type"],
      at: event.at.getTime(),
      ...(event.data === null ? {} : { data: event.data as RunEventPayload["data"] }),
    })),
    fixes: joinChunks(chunks),
    steps: stepSamplesFromJson(row.stepSamples),
  };
}

/**
 * Every run of `userId` (not deleted) with its log, as JSON text pieces: the export is streamed one run at a time
 * so that neither the server memory nor the response size limit grows with the history.
 */
export async function* exportRunSessions(db: RunSessionsDb, userId: string, now: Date): AsyncGenerator<string> {
  const ids = await db.runSession.findMany({
    where: { userId, deletedAt: null },
    orderBy: [{ startedAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  yield `{"format":"sahafit-running-export","version":1,"exportedAt":${JSON.stringify(now.toISOString())},"sessions":[`;
  let first = true;
  for (const { id } of ids) {
    const detail = await getRunSessionDetail(db, userId, id);
    if (!detail) continue;
    yield (first ? "" : ",") + JSON.stringify(detail);
    first = false;
  }
  yield "]}";
}

/** Deletes every run of `userId` (tombstones, logs removed) in one transaction; returns how many were deleted. */
export async function deleteAllRunSessions(db: RunSessionsDb, userId: string, now: Date): Promise<number> {
  return db.$transaction(async (tx) => {
    // By id, so that the logs removed are exactly those of the runs turned into tombstones
    const rows = await tx.runSession.findMany({ where: { userId, deletedAt: null }, select: { id: true } });
    if (rows.length === 0) return 0;
    const ids = rows.map((row) => row.id);
    const { count } = await tx.runSession.updateMany({
      where: { id: { in: ids }, userId, deletedAt: null },
      data: { ...tombstoneColumns(now), revision: { increment: 1 } },
    });
    await tx.runSessionEvent.deleteMany({ where: { sessionId: { in: ids } } });
    await tx.runTrackChunk.deleteMany({ where: { sessionId: { in: ids } } });
    return count;
  }, TX_OPTIONS);
}
