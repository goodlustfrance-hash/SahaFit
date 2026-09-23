import { runConfigSchema, RUN_SYNC_LIMITS } from "../sync/run-sync.schema";
import { orderRecords } from "../sync/build-sync-payload";
import { outboxId } from "../storage/run-repository";
import { replay } from "../model/track-engine";
import { personalRecords } from "../model/records";

import type { RunSync } from "../sync/run-sync-client";
import type { RunRepository } from "../storage/run-repository";
import type { RunSessionDetail, RunSessionListItem } from "../server/run-sessions.server";
import type {
  FixStatus,
  RawFix,
  RunConfig,
  RunEventRecord,
  RunMode,
  RunRecord,
  RunSessionHeader,
  RunStatus,
  RunSummary,
  SyncState,
  TrackPoint,
} from "../model/types";
import type { PersonalRecordRun, PersonalRecords } from "../model/records";
import type { RunListItem } from "../model/aggregate";

/**
 * History of runs: the pure part (merging, rebuilding, mutations with injected dependencies), used by the React
 * hooks of run-history-service.ts and unit-tested without React.
 *
 * - Local copies are the runs of the account (or the guest runs when signed out) in IndexedDB; the server copies come
 *   from GET /api/running/sessions. Merged by id: the local copy wins unless the server has a newer revision.
 * - A detail is always rebuilt from the log with replay() (the same fold as during the run), locally when the log is
 *   on this device, else from the stored events, fixes and step samples of the server.
 * - Edits (title, note, feeling, manual distance) bump the revision and queue an upload. A run that exists only on
 *   the server is first copied to the device (its log included), then edited like a local one.
 * - Never logs, never invents: a value that cannot be read is null, a run that cannot be rebuilt says so.
 */

// ---------------------------------------------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------------------------------------------

export interface RunHistoryFilters {
  /** Inclusive lower bound of the start time (ms). */
  from?: number;
  /** Exclusive upper bound of the start time (ms). */
  to?: number;
  mode?: RunMode | "all";
}

/** One run of the history list. `summary` is present for local copies (the cached engine summary), null otherwise. */
export interface RunHistoryItem extends RunListItem {
  title: string | null;
  syncState: SyncState;
  origin: "local" | "server";
  summary?: RunSummary | null;
  status: RunStatus;
  revision: number;
  endedAt: number | null;
  elapsedMs: number;
  avgPaceSecPerKm: number | null;
  feeling: number | null;
}

export type RunHistoryServerState = "ok" | "offline" | "unauthorized" | "error" | "signed_out";

export interface RunHistory {
  /** Finished runs, newest first. */
  items: RunHistoryItem[];
  /** Finished guest runs on this device that can be attached to the signed-in account (0 when signed out). */
  guestRunCount: number;
  /** Whether the server copies are included ("ok"), or why not. */
  server: RunHistoryServerState;
  /** The local storage could not be read: only the server copies are shown. */
  localError: boolean;
}

/** A run with its log, ready for the summary screen and the GPX / CSV exports. */
export interface RunDetail {
  id: string;
  origin: "local" | "server";
  ownerId: string | null;
  status: RunStatus;
  mode: RunMode;
  config: RunConfig;
  title: string | null;
  note: string | null;
  feeling: number | null;
  manualDistanceM: number | null;
  revision: number;
  syncState: SyncState;
  syncError: string | null;
  startedAt: number | null;
  endedAt: number | null;
  /** Recomputed from the log (replay), never taken from a cache. */
  summary: RunSummary;
  /** Accepted points with their segment (never joined across segments). */
  track: TrackPoint[];
  /** Every fix of the log with its seq (for GPX: toGpx({ title, startedAt, fixes, statuses, segments })). */
  fixes: Array<RawFix & { seq: number }>;
  /** seq → final status of each fix. */
  statuses: Map<number, FixStatus>;
  /** seq → segment of each accepted fix. */
  segments: Map<number, number>;
  events: RunEventRecord[];
  /** False when the edits (title, note, feeling, manual distance) are not possible (unfinished run). */
  editable: boolean;
}

export interface RunMetaPatch {
  title?: string | null;
  note?: string | null;
  feeling?: number | null;
}

export type RunHistoryErrorCode = "not_found" | "invalid_input" | "not_finished" | "not_treadmill" | "offline" | "unauthorized" | "server";

export class RunHistoryError extends Error {
  readonly code: RunHistoryErrorCode;

  constructor(code: RunHistoryErrorCode, message?: string) {
    super(message ?? code);
    this.name = "RunHistoryError";
    this.code = code;
  }
}

export interface RunHistoryDeps {
  repository: RunRepository;
  sync: Pick<RunSync, "queueUpsert" | "queueDelete">;
  fetch: typeof fetch;
  now(): number;
  /** Starts an upload round (fire and forget). */
  requestSync(): void;
  /** Sessions another tab or the live tracker is recording: never deleted from under them. */
  busySessionIds?(): Promise<Set<string>>;
}

// ---------------------------------------------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------------------------------------------

const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const nonNegative = (value: unknown): number => (isFiniteNumber(value) && value > 0 ? value : 0);
const nonNegativeOrNull = (value: unknown): number | null => (isFiniteNumber(value) && value >= 0 ? value : null);

const DISTANCE_SOURCES = new Set<RunSummary["distanceSource"]>(["gps", "manual", "steps_estimate", "none"]);
const CALORIE_STATUSES = new Set<RunSummary["calories"]["status"]>(["estimated", "partial", "unavailable"]);
const RUN_MODES = new Set<RunMode>(["free", "distance_goal", "duration_goal", "intervals", "treadmill"]);

/** Largest manual distance accepted (1 000 km): above, it is a typo. */
export const MAX_MANUAL_DISTANCE_M = 1_000_000;

export interface NormalizedRunHistoryFilters {
  from?: number;
  to?: number;
  mode: RunMode | "all";
}

/** Drops invalid values (so that equal filters give equal query keys). */
export function normalizeFilters(filters: RunHistoryFilters = {}): NormalizedRunHistoryFilters {
  const mode = filters.mode && filters.mode !== "all" && RUN_MODES.has(filters.mode) ? filters.mode : "all";
  const normalized: NormalizedRunHistoryFilters = { mode };
  if (isFiniteNumber(filters.from)) normalized.from = filters.from;
  if (isFiniteNumber(filters.to)) normalized.to = filters.to;
  return normalized;
}

export function matchesFilters(item: Pick<RunHistoryItem, "startedAt" | "mode">, filters: RunHistoryFilters): boolean {
  if (isFiniteNumber(filters.from) && !(item.startedAt >= filters.from)) return false;
  if (isFiniteNumber(filters.to) && !(item.startedAt < filters.to)) return false;
  if (filters.mode && filters.mode !== "all" && item.mode !== filters.mode) return false;
  return true;
}

/** History item from a local header (null when it has no summary to show). */
export function headerToHistoryItem(header: RunSessionHeader, summary: RunSummary | null = header.summary): RunHistoryItem | null {
  if (!summary) return null;
  return {
    id: header.id,
    startedAt: summary.startedAt ?? header.createdAt,
    mode: header.config.mode,
    distanceM: nonNegative(summary.distanceM),
    distanceSource: summary.distanceSource,
    activeMs: nonNegative(summary.activeMs),
    observedMs: nonNegative(summary.observedMs),
    activeKcal: nonNegativeOrNull(summary.calories.activeKcal),
    calorieStatus: summary.calories.status,
    steps: nonNegativeOrNull(summary.steps.count),
    title: header.title,
    syncState: header.syncState,
    origin: "local",
    summary,
    status: header.status,
    revision: header.revision,
    endedAt: summary.endedAt,
    elapsedMs: nonNegative(summary.elapsedMs),
    avgPaceSecPerKm: isFiniteNumber(summary.avgPaceSecPerKm) && summary.avgPaceSecPerKm > 0 ? summary.avgPaceSecPerKm : null,
    feeling: header.feeling,
  };
}

/** History item from a row of the server list (null when a required value is unreadable). */
export function serverToHistoryItem(row: RunSessionListItem): RunHistoryItem | null {
  const mode = row.mode as RunMode;
  const distanceSource = row.distanceSource as RunSummary["distanceSource"];
  const calorieStatus = row.calorieStatus as RunSummary["calories"]["status"];
  if (!RUN_MODES.has(mode) || !DISTANCE_SOURCES.has(distanceSource) || !isFiniteNumber(row.startedAt)) return null;
  return {
    id: row.id,
    startedAt: row.startedAt,
    mode,
    distanceM: nonNegative(row.distanceM),
    distanceSource,
    activeMs: nonNegative(row.activeMs),
    observedMs: nonNegative(row.observedMs),
    activeKcal: CALORIE_STATUSES.has(calorieStatus) && calorieStatus !== "unavailable" ? nonNegativeOrNull(row.activeKcal) : null,
    calorieStatus: CALORIE_STATUSES.has(calorieStatus) ? calorieStatus : "unavailable",
    steps: nonNegativeOrNull(row.steps),
    title: row.title,
    syncState: "synced",
    origin: "server",
    summary: null,
    status: "finished",
    revision: isFiniteNumber(row.revision) ? row.revision : 0,
    endedAt: isFiniteNumber(row.endedAt) ? row.endedAt : null,
    elapsedMs: nonNegative(row.elapsedMs),
    avgPaceSecPerKm: isFiniteNumber(row.avgPaceSecPerKm) && row.avgPaceSecPerKm > 0 ? row.avgPaceSecPerKm : null,
    feeling: isFiniteNumber(row.feeling) ? row.feeling : null,
  };
}

const newestFirst = (a: RunHistoryItem, b: RunHistoryItem) => b.startedAt - a.startedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Merge by id: the local copy wins unless the server has a newer revision (edited on another device). */
export function mergeHistory(local: readonly RunHistoryItem[], server: readonly RunHistoryItem[] | null): RunHistoryItem[] {
  const byId = new Map<string, RunHistoryItem>();
  for (const item of local) byId.set(item.id, item);
  for (const item of server ?? []) {
    const existing = byId.get(item.id);
    if (!existing || item.revision > existing.revision) byId.set(item.id, item);
  }
  return [...byId.values()].sort(newestFirst);
}

// ---------------------------------------------------------------------------------------------------------------
// Rebuilding a run from its log
// ---------------------------------------------------------------------------------------------------------------

export function recordsFromServerDetail(detail: Pick<RunSessionDetail, "events" | "fixes" | "steps">): RunRecord[] {
  const records: RunRecord[] = [];
  for (const event of detail.events ?? []) {
    records.push(
      event.data
        ? { kind: "event", seq: event.seq, type: event.type, at: event.at, data: event.data }
        : { kind: "event", seq: event.seq, type: event.type, at: event.at },
    );
  }
  for (const fix of detail.fixes ?? []) {
    const [seq, timestamp, receivedAt, lat, lon, accuracy, altitude, altitudeAccuracy, speed, heading] = fix;
    records.push({ kind: "fix", seq, timestamp, receivedAt, lat, lon, accuracy, altitude, altitudeAccuracy, speed, heading });
  }
  for (const step of detail.steps ?? []) {
    const [seq, at, total, source, baseline] = step;
    records.push(baseline ? { kind: "steps", seq, at, total, source, baseline } : { kind: "steps", seq, at, total, source });
  }
  return orderRecords(records);
}

interface DetailMeta {
  id: string;
  origin: "local" | "server";
  ownerId: string | null;
  status: RunStatus;
  config: RunConfig;
  title: string | null;
  note: string | null;
  feeling: number | null;
  manualDistanceM: number | null;
  revision: number;
  syncState: SyncState;
  syncError: string | null;
}

export function buildRunDetail(meta: DetailMeta, records: readonly RunRecord[]): RunDetail {
  const ordered = orderRecords(records);
  const rebuilt = replay(ordered, meta.config, { manualDistanceM: meta.manualDistanceM });
  const fixes: Array<RawFix & { seq: number }> = [];
  const events: RunEventRecord[] = [];
  for (const record of ordered) {
    if (record.kind === "fix") {
      const { kind: _kind, ...fix } = record;
      fixes.push(fix);
    } else if (record.kind === "event") {
      events.push(record);
    }
  }
  return {
    ...meta,
    mode: meta.config.mode,
    startedAt: rebuilt.summary.startedAt,
    endedAt: rebuilt.summary.endedAt,
    summary: rebuilt.summary,
    track: rebuilt.track,
    fixes,
    statuses: rebuilt.statuses,
    segments: new Map(rebuilt.track.map((point) => [point.seq, point.segment])),
    events,
    editable: meta.status === "finished",
  };
}

/** A local header is visible to `ownerId` when it is theirs, or a guest run of this device. */
export const isVisibleTo = (header: RunSessionHeader, ownerId: string | null) => header.ownerId === null || header.ownerId === ownerId;

// ---------------------------------------------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------------------------------------------

const queryString = (filters: RunHistoryFilters) => {
  const params = new URLSearchParams();
  if (isFiniteNumber(filters.from)) params.set("from", String(Math.floor(filters.from)));
  if (isFiniteNumber(filters.to)) params.set("to", String(Math.ceil(filters.to)));
  if (filters.mode && filters.mode !== "all") params.set("mode", filters.mode);
  const text = params.toString();
  return text ? `?${text}` : "";
};

async function getJson(deps: Pick<RunHistoryDeps, "fetch">, url: string): Promise<{ status: number; body: unknown } | null> {
  let response: Response;
  try {
    response = await deps.fetch(url, { method: "GET", credentials: "same-origin", cache: "no-store" });
  } catch {
    return null;
  }
  try {
    return { status: response.status, body: response.ok ? await response.json() : null };
  } catch {
    return { status: 502, body: null };
  }
}

/** Local summary of a finished header, replaying the log when the cached summary is missing. */
async function localItem(repository: RunRepository, header: RunSessionHeader): Promise<RunHistoryItem | null> {
  if (header.summary) return headerToHistoryItem(header);
  try {
    const records = await repository.getRecords(header.id);
    return headerToHistoryItem(header, replay(records, header.config, { manualDistanceM: header.manualDistanceM }).summary);
  } catch {
    return null;
  }
}

export async function loadRunHistory(
  deps: Pick<RunHistoryDeps, "repository" | "fetch">,
  ownerId: string | null,
  filters: RunHistoryFilters,
): Promise<RunHistory> {
  const { repository } = deps;
  let localError = false;
  let local: RunHistoryItem[] = [];
  let guestRunCount = 0;
  try {
    const headers = (await repository.listSessions(ownerId)).filter((header) => header.status === "finished");
    const items = await Promise.all(headers.map((header) => localItem(repository, header)));
    local = items.filter((item): item is RunHistoryItem => item !== null && matchesFilters(item, filters));
    if (ownerId !== null) guestRunCount = (await repository.listSessions(null)).filter((header) => header.status === "finished").length;
  } catch {
    localError = true;
  }

  let server: RunHistoryItem[] | null = null;
  let serverState: RunHistoryServerState = "signed_out";
  if (ownerId !== null) {
    const response = await getJson(deps, `/api/running/sessions${queryString(filters)}`);
    if (!response) serverState = "offline";
    else if (response.status === 401) serverState = "unauthorized";
    else if (response.status !== 200 || !response.body || typeof response.body !== "object") serverState = "error";
    else {
      const rows = (response.body as { sessions?: unknown }).sessions;
      server = Array.isArray(rows)
        ? rows
            .map((row) => serverToHistoryItem(row as RunSessionListItem))
            .filter((item): item is RunHistoryItem => item !== null && matchesFilters(item, filters))
        : [];
      serverState = "ok";
    }
  }
  return { items: mergeHistory(local, server), guestRunCount, server: serverState, localError };
}

/** Reads the server copy of a run. null when it does not exist for this account. */
async function fetchServerDetail(deps: Pick<RunHistoryDeps, "fetch">, id: string): Promise<RunSessionDetail | null> {
  const response = await getJson(deps, `/api/running/sessions/${encodeURIComponent(id)}`);
  if (!response) throw new RunHistoryError("offline");
  if (response.status === 404 || response.status === 400) return null;
  if (response.status === 401) throw new RunHistoryError("unauthorized");
  const session =
    response.status === 200 && response.body && typeof response.body === "object" ? (response.body as { session?: unknown }).session : null;
  if (!session || typeof session !== "object") throw new RunHistoryError("server");
  return session as RunSessionDetail;
}

function serverMeta(detail: RunSessionDetail, ownerId: string): DetailMeta | null {
  const config = runConfigSchema.safeParse(detail.config);
  if (!config.success) return null;
  return {
    id: detail.id,
    origin: "server",
    ownerId,
    status: "finished",
    config: config.data as RunConfig,
    title: detail.title,
    note: detail.note,
    feeling: detail.feeling,
    manualDistanceM: nonNegativeOrNull(detail.manualDistanceM),
    revision: detail.revision,
    syncState: "synced",
    syncError: null,
  };
}

const localMeta = (header: RunSessionHeader): DetailMeta => ({
  id: header.id,
  origin: "local",
  ownerId: header.ownerId,
  status: header.status,
  config: header.config,
  title: header.title,
  note: header.note,
  feeling: header.feeling,
  manualDistanceM: header.manualDistanceM,
  revision: header.revision,
  syncState: header.syncState,
  syncError: header.syncError,
});

/** The run, from the device when its log is here, else from the server. null when it does not exist (for this account). */
export async function loadRunDetail(
  deps: Pick<RunHistoryDeps, "repository" | "fetch">,
  id: string,
  ownerId: string | null,
): Promise<RunDetail | null> {
  let header: RunSessionHeader | null = null;
  try {
    header = await deps.repository.getSession(id);
  } catch {
    header = null;
  }
  if (header && isVisibleTo(header, ownerId)) {
    const records = await deps.repository.getRecords(id);
    const local = buildRunDetail(localMeta(header), records);
    return local;
  }
  if (ownerId === null) return null;
  const detail = await fetchServerDetail(deps, id);
  if (!detail) return null;
  const meta = serverMeta(detail, ownerId);
  if (!meta) throw new RunHistoryError("server", "The stored run cannot be read");
  return buildRunDetail(meta, recordsFromServerDetail(detail));
}

// ---------------------------------------------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------------------------------------------

/** The local header of a run, copying it (with its log) from the server first when it only exists there. */
async function ensureLocalCopy(deps: RunHistoryDeps, id: string, ownerId: string | null): Promise<RunSessionHeader> {
  const header = await deps.repository.getSession(id);
  if (header && isVisibleTo(header, ownerId)) return header;
  if (header || ownerId === null) throw new RunHistoryError("not_found");
  const detail = await fetchServerDetail(deps, id);
  if (!detail) throw new RunHistoryError("not_found");
  const meta = serverMeta(detail, ownerId);
  if (!meta) throw new RunHistoryError("server", "The stored run cannot be read");
  const records = recordsFromServerDetail(detail);
  const rebuilt = replay(records, meta.config, { manualDistanceM: meta.manualDistanceM });
  if (rebuilt.summary.status !== "finished") throw new RunHistoryError("server", "The stored run has no end");
  const lastRecordAt = records.reduce(
    (max, record) => Math.max(max, record.kind === "fix" ? record.receivedAt : record.at),
    detail.clientCreatedAt,
  );
  const copy: RunSessionHeader = {
    id,
    ownerId,
    status: "finished",
    config: meta.config,
    createdAt: detail.clientCreatedAt,
    updatedAt: detail.clientUpdatedAt,
    summary: rebuilt.summary,
    manualDistanceM: meta.manualDistanceM,
    title: meta.title,
    note: meta.note,
    feeling: meta.feeling,
    revision: detail.revision,
    syncedRevision: detail.revision,
    syncState: "synced",
    syncError: null,
    nextSeq: records.reduce((max, record) => Math.max(max, record.seq + 1), 0),
    lastRecordAt,
  };
  await deps.repository.createSession(copy);
  try {
    await deps.repository.appendRecords(id, records, { lastRecordAt });
  } catch (error) {
    // Never leave a header without its log (it would hide the server copy)
    await deps.repository.deleteSession(id).catch(() => undefined);
    throw error;
  }
  return copy;
}

const cleanText = (value: string | null | undefined, max: number): string | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") throw new RunHistoryError("invalid_input");
  const trimmed = value.trim();
  if (trimmed.length > max) throw new RunHistoryError("invalid_input", "Text too long");
  return trimmed.length > 0 ? trimmed : null;
};

export async function updateRunMeta(deps: RunHistoryDeps, ownerId: string | null, id: string, patch: RunMetaPatch): Promise<void> {
  const title = cleanText(patch.title, RUN_SYNC_LIMITS.maxTitleLength);
  const note = cleanText(patch.note, RUN_SYNC_LIMITS.maxNoteLength);
  const feeling = patch.feeling;
  if (feeling !== undefined && feeling !== null && !(Number.isInteger(feeling) && feeling >= 1 && feeling <= 5)) {
    throw new RunHistoryError("invalid_input", "Feeling must be 1 to 5");
  }
  const header = await ensureLocalCopy(deps, id, ownerId);
  if (header.status !== "finished") throw new RunHistoryError("not_finished");
  const now = deps.now();
  await deps.repository.mutateSession(id, (current) => {
    const next: Partial<RunSessionHeader> = {};
    if (title !== undefined && title !== current.title) next.title = title;
    if (note !== undefined && note !== current.note) next.note = note;
    if (feeling !== undefined && feeling !== current.feeling) next.feeling = feeling;
    if (Object.keys(next).length === 0) return null;
    return { ...next, revision: current.revision + 1, updatedAt: now };
  });
  if (header.ownerId !== null) {
    await deps.sync.queueUpsert(id);
    deps.requestSync();
  }
}

/** Distance entered after a treadmill run (metres, null removes it): the summary is recomputed from the log. */
export async function setManualDistance(deps: RunHistoryDeps, ownerId: string | null, id: string, meters: number | null): Promise<void> {
  if (meters !== null && !(isFiniteNumber(meters) && meters > 0 && meters <= MAX_MANUAL_DISTANCE_M)) {
    throw new RunHistoryError("invalid_input", "Distance out of range");
  }
  const header = await ensureLocalCopy(deps, id, ownerId);
  if (header.status !== "finished") throw new RunHistoryError("not_finished");
  if (header.config.mode !== "treadmill") throw new RunHistoryError("not_treadmill");
  const records = await deps.repository.getRecords(id);
  const { summary } = replay(records, header.config, { manualDistanceM: meters });
  const now = deps.now();
  await deps.repository.mutateSession(id, (current) =>
    current.manualDistanceM === meters ? null : { manualDistanceM: meters, summary, revision: current.revision + 1, updatedAt: now },
  );
  if (header.ownerId !== null) {
    await deps.sync.queueUpsert(id);
    deps.requestSync();
  }
}

/**
 * Deletes a finished run: the local copy at once and, for a run of an account, the server copy through the outbox
 * (a tombstone, so that an old copy never comes back). `serverRevision` is the revision shown in the history for a
 * run that only exists on the server (any value works: the server keeps the highest).
 */
export async function deleteRun(deps: RunHistoryDeps, ownerId: string | null, id: string, serverRevision?: number): Promise<void> {
  const header = await deps.repository.getSession(id);
  if (header && isVisibleTo(header, ownerId)) {
    if (header.status !== "finished") throw new RunHistoryError("not_finished");
    await deps.sync.queueDelete(id);
    if (header.ownerId !== null) deps.requestSync();
    return;
  }
  if (header || ownerId === null) throw new RunHistoryError("not_found");
  const now = deps.now();
  await deps.repository.enqueue({
    id: outboxId("delete", id),
    kind: "delete",
    sessionId: id,
    ownerId,
    revision: Math.max(1, Math.floor(isFiniteNumber(serverRevision) ? serverRevision + 1 : 1)),
    attempts: 0,
    nextAttemptAt: now,
    lastError: null,
    createdAt: now,
  });
  deps.requestSync();
}

/** Gives the finished guest runs of this device to the account and queues their upload. Returns how many. */
export async function attachGuestRuns(deps: RunHistoryDeps, userId: string): Promise<number> {
  if (!userId) throw new RunHistoryError("invalid_input");
  const guests = (await deps.repository.listSessions(null)).filter((header) => header.status === "finished");
  const now = deps.now();
  let attached = 0;
  for (const guest of guests) {
    const updated = await deps.repository.mutateSession(guest.id, (current) =>
      current.ownerId === null && current.status === "finished" ? { ownerId: userId, updatedAt: now, syncError: null } : null,
    );
    if (updated?.ownerId === userId) {
      attached++;
      await deps.sync.queueUpsert(guest.id);
    }
  }
  if (attached > 0) deps.requestSync();
  return attached;
}

export interface RunExport {
  blob: Blob;
  filename: string;
  /** Runs of this device included (with their full log). */
  deviceRunCount: number;
  /** Whether the copy of the account was included, or why not. */
  account: RunHistoryServerState;
}

/**
 * Everything, as one JSON file: the runs of this device (header and full log) and, when signed in, the export of the
 * account (GET /api/running/export). The same run can appear in both parts: the device part is what this phone holds,
 * the account part what the server holds.
 */
export async function exportAllRuns(deps: RunHistoryDeps, ownerId: string | null): Promise<RunExport> {
  const headers = await deps.repository.listSessions(ownerId);
  const device: Array<{ header: RunSessionHeader; records: RunRecord[] }> = [];
  for (const header of headers) device.push({ header, records: await deps.repository.getRecords(header.id) });

  let account: unknown = null;
  let accountState: RunHistoryServerState = "signed_out";
  if (ownerId !== null) {
    let response: Response | null = null;
    try {
      response = await deps.fetch("/api/running/export", { method: "GET", credentials: "same-origin", cache: "no-store" });
    } catch {
      response = null;
    }
    if (!response) accountState = "offline";
    else if (response.status === 401) accountState = "unauthorized";
    else if (!response.ok) accountState = "error";
    else {
      try {
        account = JSON.parse(await response.text());
        accountState = "ok";
      } catch {
        accountState = "error";
      }
    }
  }

  const exportedAt = new Date(deps.now());
  const content = {
    format: "sahafit-running-device-export",
    version: 1,
    exportedAt: exportedAt.toISOString(),
    device: { sessions: device },
    account,
    accountState,
  };
  return {
    blob: new Blob([JSON.stringify(content)], { type: "application/json;charset=utf-8" }),
    filename: `sahafit-courses-${exportedAt.toISOString().slice(0, 10)}.json`,
    deviceRunCount: device.length,
    account: accountState,
  };
}

export interface DeleteAllResult {
  deletedLocal: number;
  /** "deleted": the server copies are gone (tombstones); "failed": retry online; "signed_out": device only. */
  server: "deleted" | "failed" | "signed_out";
  /** Runs left because they are being recorded (in this tab or another one). */
  skipped: number;
}

/**
 * Deletes every run of the account (or every guest run when signed out) on this device, and on the server when
 * signed in (DELETE /api/running/sessions). Local runs of the account also get a deletion in the outbox, so that an
 * upload still in flight cannot bring one back. Runs being recorded are left alone.
 */
export async function deleteAllRuns(deps: RunHistoryDeps, ownerId: string | null): Promise<DeleteAllResult> {
  let server: DeleteAllResult["server"] = "signed_out";
  if (ownerId !== null) {
    try {
      const response = await deps.fetch("/api/running/sessions", { method: "DELETE", credentials: "same-origin", cache: "no-store" });
      server = response.ok ? "deleted" : "failed";
    } catch {
      server = "failed";
    }
  }
  const busy = (await deps.busySessionIds?.().catch(() => new Set<string>())) ?? new Set<string>();
  const headers = await deps.repository.listSessions(ownerId);
  let deletedLocal = 0;
  let skipped = 0;
  for (const header of headers) {
    if (busy.has(header.id)) {
      skipped++;
      continue;
    }
    await deps.sync.queueDelete(header.id);
    deletedLocal++;
  }
  if (ownerId !== null) deps.requestSync();
  return { deletedLocal, server, skipped };
}

// ---------------------------------------------------------------------------------------------------------------
// Personal records
// ---------------------------------------------------------------------------------------------------------------

export interface RunRecordsResult {
  records: PersonalRecords;
  /** Finished runs whose log is on this device (they give the records). */
  usedRunCount: number;
}

/** Records of one run, by `${id}:${revision}` (small: the traces themselves are not kept). */
const recordsCache = new Map<string, PersonalRecords>();

/** Same result as personalRecords() over all the runs, from the records of each run (same order, same ties). */
export function mergePersonalRecords(parts: readonly PersonalRecords[]): PersonalRecords {
  let longest: PersonalRecords["longest"] = null;
  let manualLongest: PersonalRecords["manual"]["longest"] = null;
  const efforts = new Map<number, PersonalRecords["bestEfforts"][number]>();
  for (const part of parts) {
    if (part.longest && (!longest || part.longest.distanceM > longest.distanceM)) longest = part.longest;
    const manual = part.manual.longest;
    if (manual && (!manualLongest || manual.distanceM > manualLongest.distanceM)) manualLongest = manual;
    for (const effort of part.bestEfforts) {
      const current = efforts.get(effort.distanceM);
      if (!current || effort.durationMs < current.durationMs) efforts.set(effort.distanceM, effort);
    }
  }
  const bestEfforts = [...efforts.values()].sort((a, b) => a.distanceM - b.distanceM);
  return { longest, bestEfforts, manual: { longest: manualLongest } };
}

/**
 * Personal records from the finished runs whose log is on this device (the best efforts need the whole trace, which
 * the server list does not carry). Each run is replayed once per revision.
 */
export async function loadRunRecords(deps: Pick<RunHistoryDeps, "repository">, ownerId: string | null): Promise<RunRecordsResult> {
  const headers = (await deps.repository.listSessions(ownerId)).filter((header) => header.status === "finished");
  const parts: PersonalRecords[] = [];
  for (const header of headers) {
    const key = `${header.id}:${header.revision}`;
    let part = recordsCache.get(key);
    if (!part) {
      const records = await deps.repository.getRecords(header.id);
      const rebuilt = replay(records, header.config, { manualDistanceM: header.manualDistanceM });
      if (rebuilt.summary.status !== "finished") continue;
      const { summary, track } = rebuilt;
      const run: PersonalRecordRun = { id: header.id, summary, track, gaps: summary.gaps, verified: true };
      part = personalRecords([run]);
      recordsCache.set(key, part);
    }
    parts.push(part);
  }
  return { records: mergePersonalRecords(parts), usedRunCount: parts.length };
}
