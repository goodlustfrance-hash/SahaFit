import { runConfigSchema, RUN_SYNC_LIMITS, RUN_SYNC_OWNER_HEADER } from "../sync/run-sync.schema";
import { orderRecords } from "../sync/build-sync-payload";
import { outboxId } from "../storage/run-repository";
import { RUN_ALGORITHM_VERSION } from "../model/types";
import { replay } from "../model/track-engine";
import { personalRecords } from "../model/records";

import type { RunSync } from "../sync/run-sync-client";
import type { OutboxOp, RunRepository } from "../storage/run-repository";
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
 *   from GET /api/running/sessions. Merged by id: the local copy wins unless the server has a newer revision. The
 *   local part and the server part load separately, so the runs of the device never wait for the network.
 * - A run deleted on this device stays hidden while its deletion waits in the outbox. A synced copy that the account
 *   no longer holds (deleted on another device, "delete all" elsewhere) is removed from the device once the server
 *   confirms it (404). A copy with changes not sent yet is never removed.
 * - A detail is always rebuilt from the log with replay() (the same fold as during the run), locally when the log is
 *   on this device, else from the stored events, fixes and step samples of the server. A synced local copy older than
 *   the server copy (edited on another device) is brought up to date first.
 * - Edits (title, note, feeling, manual distance) bump the revision above the newest known one and queue an upload.
 *   A run that exists only on the server is first copied to the device (its log included), then edited like a local
 *   one.
 * - Every request names the account the page shows (X-Run-Owner) and has a deadline: a 409 means the browser session
 *   is another account (nothing of it is shown or used), a stalled connection is treated as offline.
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

/** One run of the history list. `summary` is present for local copies (the engine summary), null otherwise. */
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

/**
 * Whether the server copies are included ("ok"), or why not. "pending": still loading (the local runs are shown);
 * "account_mismatch": the browser session is another account than the one shown (409), nothing of it is used.
 */
export type RunHistoryServerState = "ok" | "pending" | "offline" | "unauthorized" | "account_mismatch" | "error" | "signed_out";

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

/** The runs of this device (read without the network). */
export interface LocalRunHistory {
  items: RunHistoryItem[];
  guestRunCount: number;
  localError: boolean;
  /** Runs deleted on this device whose deletion has not reached the server yet: never shown. */
  deletedIds: string[];
}

/** The runs of the account, as the server lists them. */
export interface ServerRunHistory {
  /** null when the server could not be read (see state). */
  items: RunHistoryItem[] | null;
  state: RunHistoryServerState;
  /** Deletions waiting in the outbox when the list was read. */
  deletedIds: string[];
  /** Synced local copies removed because the account no longer holds them (deleted elsewhere). */
  purgedIds: string[];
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

export type RunHistoryErrorCode =
  | "not_found"
  | "invalid_input"
  | "manual_distance_too_fast"
  | "not_finished"
  | "not_treadmill"
  | "offline"
  | "unauthorized"
  | "account_mismatch"
  | "server";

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
  /** Time allowed for the answer headers of a request (default HISTORY_REQUEST_TIMEOUT_MS). */
  requestTimeoutMs?: number;
  /** Time allowed to read an answer body (default HISTORY_BODY_TIMEOUT_MS). */
  bodyTimeoutMs?: number;
  /** A request got 401 or 409: the page's idea of the account is stale (the page checks its session again). */
  onStaleSession?(): void;
}

type ServerDeps = Pick<RunHistoryDeps, "fetch" | "requestTimeoutMs" | "bodyTimeoutMs" | "onStaleSession">;

// ---------------------------------------------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------------------------------------------

const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const nonNegative = (value: unknown): number => (isFiniteNumber(value) && value > 0 ? value : 0);
const nonNegativeOrNull = (value: unknown): number | null => (isFiniteNumber(value) && value >= 0 ? value : null);

const DISTANCE_SOURCES = new Set<RunSummary["distanceSource"]>(["gps", "manual", "steps_estimate", "none"]);
const CALORIE_STATUSES = new Set<RunSummary["calories"]["status"]>(["estimated", "partial", "unavailable"]);
const RUN_MODES = new Set<RunMode>(["free", "distance_goal", "duration_goal", "intervals", "treadmill"]);

/** A request whose answer headers take longer is abandoned as offline (weak signal: connected but nothing flows). */
export const HISTORY_REQUEST_TIMEOUT_MS = 8_000;
/** Reading an answer body (the log of a long run) may take longer on a slow link, never forever. */
export const HISTORY_BODY_TIMEOUT_MS = 60_000;
/** The export of a whole account can be several MB. */
const EXPORT_BODY_TIMEOUT_MS = 180_000;
/** Most runs GET /api/running/sessions returns (server RUN_LIST_LIMIT): a shorter list is the whole account. */
export const SERVER_LIST_LIMIT = 500;
/** Runs missing from the account checked per history load (one request each): the rest wait for the next load. */
const MAX_REMOTE_DELETION_CHECKS = 20;

/** Smallest treadmill distance accepted (10 m). */
export const MIN_MANUAL_DISTANCE_M = 10;
/** Largest treadmill distance accepted (100 km in one session): above, it is a typo. */
export const MAX_MANUAL_DISTANCE_M = 100_000;
/** Fastest average accepted for a typed treadmill distance: above, the distance or the run does not match. */
export const MAX_MANUAL_SPEED_KMH = 30;

export type ManualDistanceProblem = "out_of_range" | "too_fast";

const isManualDistanceInRange = (meters: number) =>
  isFiniteNumber(meters) && meters >= MIN_MANUAL_DISTANCE_M && meters <= MAX_MANUAL_DISTANCE_M;

/**
 * Why a treadmill distance typed after the run cannot be right, or null. `activeMs` is the active time of the run: the
 * average speed over it must stay at most MAX_MANUAL_SPEED_KMH (2.5 km in 16 s is a typing error, not a run).
 */
export function manualDistanceProblem(meters: number, activeMs: number): ManualDistanceProblem | null {
  if (!isManualDistanceInRange(meters)) return "out_of_range";
  if (!(isFiniteNumber(activeMs) && activeMs > 0)) return "too_fast";
  const kmh = meters / 1000 / (activeMs / 3_600_000);
  return kmh > MAX_MANUAL_SPEED_KMH ? "too_fast" : null;
}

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

const hasNoFilter = (filters: RunHistoryFilters) =>
  !isFiniteNumber(filters.from) && !isFiniteNumber(filters.to) && (!filters.mode || filters.mode === "all");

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

/**
 * The history shown: the local runs (at once) merged with the server list when it has arrived (`server` undefined:
 * still loading). Runs deleted on this device, or removed because the account deleted them, are never shown.
 */
export function combineRunHistory(local: LocalRunHistory, server: ServerRunHistory | undefined): RunHistory {
  const hidden = new Set([...local.deletedIds, ...(server?.deletedIds ?? []), ...(server?.purgedIds ?? [])]);
  const visible = (item: RunHistoryItem) => !hidden.has(item.id);
  const serverItems = server?.items ? server.items.filter(visible) : null;
  return {
    items: mergeHistory(local.items.filter(visible), serverItems),
    guestRunCount: local.guestRunCount,
    server: server ? server.state : "pending",
    localError: local.localError,
  };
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

/** A copy of the account that the server acknowledged, with no change of this device waiting to be sent. */
const isSyncedCopy = (header: RunSessionHeader) =>
  header.syncState === "synced" && header.syncedRevision >= 1 && header.syncedRevision >= header.revision;

// ---------------------------------------------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------------------------------------------

const queryString = (filters: RunHistoryFilters) => {
  const params = new URLSearchParams();
  if (isFiniteNumber(filters.from)) params.set("from", String(Math.floor(filters.from)));
  if (isFiniteNumber(filters.to)) params.set("to", String(Math.ceil(filters.to)));
  if (filters.mode && filters.mode !== "all") params.set("mode", filters.mode);
  const text = params.toString();
  return text ? `?${text}` : "";
};

const detailUrl = (id: string) => `/api/running/sessions/${encodeURIComponent(id)}`;

/** Settles with the task, or with null after `ms` (then calls onTimeout). A late rejection is ignored. */
async function withDeadline<T>(task: Promise<T>, ms: number, onTimeout: () => void): Promise<{ value: T } | null> {
  task.catch(() => undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      onTimeout();
      resolve(null);
    }, ms);
  });
  try {
    return await Promise.race([task.then((value) => ({ value })), expired]);
  } finally {
    clearTimeout(timer);
  }
}

interface ServerAnswer {
  status: number;
  body: unknown;
}

/**
 * One request to the running API for the account `ownerId` (X-Run-Owner, URI-encoded like the sync client). Null when
 * the server cannot be reached or does not answer in time (both mean "offline" for the caller). The body is read only
 * for a successful answer and only when asked.
 */
async function serverRequest(
  deps: ServerDeps,
  ownerId: string,
  url: string,
  method: "GET" | "DELETE",
  read: "json" | "none",
  bodyTimeoutMs = deps.bodyTimeoutMs ?? HISTORY_BODY_TIMEOUT_MS,
): Promise<ServerAnswer | null> {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const abort = () => controller?.abort();
  let response: Response;
  try {
    const answer = await withDeadline(
      deps.fetch(url, {
        method,
        credentials: "same-origin",
        cache: "no-store",
        headers: { [RUN_SYNC_OWNER_HEADER]: encodeURIComponent(ownerId) },
        signal: controller?.signal,
      }),
      deps.requestTimeoutMs ?? HISTORY_REQUEST_TIMEOUT_MS,
      abort,
    );
    if (!answer) return null;
    response = answer.value;
  } catch {
    return null;
  }
  if (response.status === 401 || response.status === 409) {
    try {
      deps.onStaleSession?.();
    } catch {
      // The answer is handled all the same
    }
  }
  if (!response.ok || read === "none") {
    // The answer body is not needed: free the connection
    if (typeof response.body?.cancel === "function") response.body.cancel().catch(() => undefined);
    return { status: response.status, body: null };
  }
  try {
    const body = await withDeadline(response.json() as Promise<unknown>, bodyTimeoutMs, abort);
    return body ? { status: response.status, body: body.value } : null;
  } catch {
    return { status: 502, body: null };
  }
}

/** State of an answer that is not a success. */
function failureState(answer: ServerAnswer | null): RunHistoryServerState {
  if (!answer) return "offline";
  if (answer.status === 401) return "unauthorized";
  if (answer.status === 409) return "account_mismatch";
  return "error";
}

async function pendingDeletionIds(repository: RunRepository): Promise<Set<string>> {
  let ops: OutboxOp[];
  try {
    ops = await repository.listOutbox();
  } catch {
    return new Set();
  }
  return new Set(ops.filter((op) => op.kind === "delete").map((op) => op.sessionId));
}

// ---------------------------------------------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------------------------------------------

/**
 * Local summary of a finished header. The cached summary is used only when the current engine computed it: after an
 * engine change the log is replayed (and the fresh summary cached), so that the list, the totals and the chart show
 * the numbers of the detail, which always replays.
 */
async function localItem(repository: RunRepository, header: RunSessionHeader): Promise<RunHistoryItem | null> {
  if (header.summary && header.summary.algorithmVersion === RUN_ALGORITHM_VERSION) return headerToHistoryItem(header);
  let summary: RunSummary;
  try {
    const records = await repository.getRecords(header.id);
    summary = replay(records, header.config, { manualDistanceM: header.manualDistanceM }).summary;
  } catch {
    return null;
  }
  // A cache refresh, not a change of the run: no new revision, nothing to upload
  await repository
    .mutateSession(header.id, (current) =>
      current.status === "finished" && current.summary?.algorithmVersion !== RUN_ALGORITHM_VERSION ? { summary } : null,
    )
    .catch(() => undefined);
  return headerToHistoryItem(header, summary);
}

/** The finished runs of this device for `ownerId` (guest runs when null), without any request. */
export async function loadLocalRunHistory(
  deps: Pick<RunHistoryDeps, "repository">,
  ownerId: string | null,
  filters: RunHistoryFilters,
): Promise<LocalRunHistory> {
  const { repository } = deps;
  const deleted = await pendingDeletionIds(repository);
  let localError = false;
  let items: RunHistoryItem[] = [];
  let guestRunCount = 0;
  try {
    const headers = (await repository.listSessions(ownerId)).filter((header) => header.status === "finished" && !deleted.has(header.id));
    const all = await Promise.all(headers.map((header) => localItem(repository, header)));
    items = all.filter((item): item is RunHistoryItem => item !== null && matchesFilters(item, filters));
    if (ownerId !== null) guestRunCount = (await repository.listSessions(null)).filter((header) => header.status === "finished").length;
  } catch {
    localError = true;
  }
  return { items, guestRunCount, localError, deletedIds: [...deleted] };
}

/**
 * Removes the synced local copies of the account that the complete server list no longer contains, once the server
 * confirms each one is gone (404: deleted on another device or by "delete all"). A copy with a change waiting to be
 * sent, or with an op in the outbox, is never removed. Returns the removed ids.
 */
async function purgeDeletedOnAccount(
  deps: Pick<RunHistoryDeps, "repository"> & ServerDeps,
  ownerId: string,
  listedIds: ReadonlySet<string>,
): Promise<string[]> {
  const { repository } = deps;
  let headers: RunSessionHeader[];
  let ops: OutboxOp[];
  try {
    [headers, ops] = await Promise.all([repository.listSessions(ownerId), repository.listOutbox()]);
  } catch {
    return [];
  }
  const queued = new Set(ops.map((op) => op.sessionId));
  const candidates = headers
    .filter((header) => header.ownerId === ownerId && header.status === "finished" && isSyncedCopy(header))
    .filter((header) => !listedIds.has(header.id) && !queued.has(header.id))
    .slice(0, MAX_REMOTE_DELETION_CHECKS);
  const purged: string[] = [];
  for (const candidate of candidates) {
    const answer = await serverRequest(deps, ownerId, detailUrl(candidate.id), "GET", "none");
    // The connection failed: the other checks wait for the next load
    if (!answer) break;
    if (answer.status !== 404) continue;
    try {
      // Still the same synced copy (not edited in the meantime): the account no longer has it
      const current = await repository.getSession(candidate.id);
      if (!current || current.ownerId !== ownerId || current.revision !== candidate.revision || !isSyncedCopy(current)) continue;
      if ((await repository.listOutbox()).some((op) => op.sessionId === candidate.id)) continue;
      await repository.deleteSession(candidate.id);
      purged.push(candidate.id);
    } catch {
      // Left for the next load
    }
  }
  return purged;
}

/** The runs of the account on the server (nothing when signed out). Never throws. */
export async function loadServerRunHistory(
  deps: Pick<RunHistoryDeps, "repository"> & ServerDeps,
  ownerId: string | null,
  filters: RunHistoryFilters,
): Promise<ServerRunHistory> {
  if (ownerId === null) return { items: null, state: "signed_out", deletedIds: [], purgedIds: [] };
  const answer = await serverRequest(deps, ownerId, `/api/running/sessions${queryString(filters)}`, "GET", "json");
  const deleted = await pendingDeletionIds(deps.repository);
  const deletedIds = [...deleted];
  if (!answer || answer.status !== 200) return { items: null, state: failureState(answer), deletedIds, purgedIds: [] };
  const rows = answer.body && typeof answer.body === "object" ? (answer.body as { sessions?: unknown }).sessions : null;
  if (!Array.isArray(rows)) return { items: null, state: "error", deletedIds, purgedIds: [] };
  const items = rows
    .map((row) => (row && typeof row === "object" ? serverToHistoryItem(row as RunSessionListItem) : null))
    .filter((item): item is RunHistoryItem => item !== null && matchesFilters(item, filters) && !deleted.has(item.id));
  // Only a complete list (no filter, below the limit) can say that a run is gone from the account
  let purgedIds: string[] = [];
  if (hasNoFilter(filters) && rows.length < SERVER_LIST_LIMIT) {
    const listedIds = new Set(rows.map((row) => (row && typeof row === "object" ? String((row as { id?: unknown }).id) : "")));
    purgedIds = await purgeDeletedOnAccount(deps, ownerId, listedIds);
  }
  return { items, state: "ok", deletedIds, purgedIds };
}

/** Local and server parts together (the hooks load them separately so that the local runs never wait). */
export async function loadRunHistory(
  deps: Pick<RunHistoryDeps, "repository"> & ServerDeps,
  ownerId: string | null,
  filters: RunHistoryFilters,
): Promise<RunHistory> {
  const [local, server] = await Promise.all([loadLocalRunHistory(deps, ownerId, filters), loadServerRunHistory(deps, ownerId, filters)]);
  return combineRunHistory(local, server);
}

/** Reads the server copy of a run of `ownerId`. null when it does not exist for this account. */
async function fetchServerDetail(deps: ServerDeps, ownerId: string, id: string): Promise<RunSessionDetail | null> {
  const answer = await serverRequest(deps, ownerId, detailUrl(id), "GET", "json");
  if (!answer) throw new RunHistoryError("offline");
  if (answer.status === 404 || answer.status === 400) return null;
  if (answer.status === 401) throw new RunHistoryError("unauthorized");
  if (answer.status === 409) throw new RunHistoryError("account_mismatch");
  const session = answer.status === 200 && answer.body && typeof answer.body === "object" ? (answer.body as { session?: unknown }).session : null;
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

/**
 * Replaces the fields of a synced local copy by those of a newer server copy (edited on another device). The log of a
 * finished run never changes: the local records are kept and the summary is replayed with the server values. Nothing
 * is written when the local copy changed meanwhile.
 */
async function replaceWithServerCopy(deps: Pick<RunHistoryDeps, "repository">, header: RunSessionHeader, detail: RunSessionDetail) {
  if (header.ownerId === null) return null;
  const meta = serverMeta(detail, header.ownerId);
  if (!meta) return null;
  const records = await deps.repository.getRecords(header.id);
  const { summary } = replay(records, meta.config, { manualDistanceM: meta.manualDistanceM });
  return deps.repository.mutateSession(header.id, (current) => {
    if (current.revision !== header.revision || current.ownerId !== header.ownerId || !isSyncedCopy(current)) return null;
    return {
      config: meta.config,
      title: meta.title,
      note: meta.note,
      feeling: meta.feeling,
      manualDistanceM: meta.manualDistanceM,
      summary,
      revision: detail.revision,
      syncedRevision: detail.revision,
      syncState: "synced",
      syncError: null,
      updatedAt: isFiniteNumber(detail.clientUpdatedAt) ? detail.clientUpdatedAt : current.updatedAt,
    };
  });
}

/**
 * Compares the local copy of a finished run of the account with the server copy. When the server holds a newer
 * revision and this device has nothing waiting to be sent, the local copy is brought up to date. Returns the header to
 * use and the server revision (null when it could not be read: offline, other account, error). `knownServerRevision`
 * (from the history list) avoids the request when it is not newer.
 */
async function freshenLocalCopy(
  deps: Pick<RunHistoryDeps, "repository"> & ServerDeps,
  header: RunSessionHeader,
  ownerId: string | null,
  knownServerRevision?: number | null,
): Promise<{ header: RunSessionHeader; serverRevision: number | null }> {
  if (ownerId === null || header.ownerId !== ownerId || header.status !== "finished") return { header, serverRevision: null };
  if (isFiniteNumber(knownServerRevision) && knownServerRevision <= header.revision) return { header, serverRevision: knownServerRevision };
  let detail: RunSessionDetail | null;
  try {
    detail = await fetchServerDetail(deps, ownerId, header.id);
  } catch {
    return { header, serverRevision: null };
  }
  if (!detail || !isFiniteNumber(detail.revision)) return { header, serverRevision: null };
  if (detail.revision <= header.revision || !isSyncedCopy(header)) return { header, serverRevision: detail.revision };
  const refreshed = await replaceWithServerCopy(deps, header, detail).catch(() => null);
  return { header: refreshed ?? header, serverRevision: detail.revision };
}

/**
 * Brings the synced local copy of a run of the account up to date with a newer server copy. True when the local copy
 * was replaced (the detail must be reloaded).
 */
export async function refreshRunFromServer(
  deps: Pick<RunHistoryDeps, "repository"> & ServerDeps,
  id: string,
  ownerId: string | null,
  options: { serverRevision?: number | null } = {},
): Promise<boolean> {
  const header = await deps.repository.getSession(id).catch(() => null);
  if (!header || !isSyncedCopy(header)) return false;
  const result = await freshenLocalCopy(deps, header, ownerId, options.serverRevision);
  return result.header.revision !== header.revision;
}

export interface LoadRunDetailOptions {
  /**
   * Compare a synced local copy of the account with the server copy first, and use the newer one (default true). The
   * hooks show the local copy at once and do this in the background (refreshRunFromServer).
   */
  checkServer?: boolean;
  /** Revision of the server copy when already known (history list): no request unless it is newer. */
  serverRevision?: number | null;
}

/** The run, from the device when its log is here, else from the server. null when it does not exist (for this account). */
export async function loadRunDetail(
  deps: Pick<RunHistoryDeps, "repository"> & ServerDeps,
  id: string,
  ownerId: string | null,
  options: LoadRunDetailOptions = {},
): Promise<RunDetail | null> {
  // Deleted on this device, the deletion not on the server yet
  if ((await pendingDeletionIds(deps.repository)).has(id)) return null;
  let header: RunSessionHeader | null = null;
  try {
    header = await deps.repository.getSession(id);
  } catch {
    header = null;
  }
  if (header && isVisibleTo(header, ownerId)) {
    if (options.checkServer !== false && isSyncedCopy(header)) {
      header = (await freshenLocalCopy(deps, header, ownerId, options.serverRevision)).header;
    }
    const records = await deps.repository.getRecords(id);
    return buildRunDetail(localMeta(header), records);
  }
  if (ownerId === null) return null;
  const detail = await fetchServerDetail(deps, ownerId, id);
  if (!detail) return null;
  const meta = serverMeta(detail, ownerId);
  if (!meta) throw new RunHistoryError("server", "The stored run cannot be read");
  return buildRunDetail(meta, recordsFromServerDetail(detail));
}

// ---------------------------------------------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------------------------------------------

/**
 * The local header of a run about to be edited, copying it (with its log) from the server first when it only exists
 * there, and bringing a synced copy up to date first when the server holds a newer revision. `baseRevision` is the
 * newest revision known (local or server): the edit must go above it, or the server would answer "unchanged" and
 * the edit would never reach the account.
 */
async function prepareEdit(
  deps: RunHistoryDeps,
  id: string,
  ownerId: string | null,
): Promise<{ header: RunSessionHeader; baseRevision: number }> {
  if ((await pendingDeletionIds(deps.repository)).has(id)) throw new RunHistoryError("not_found");
  const existing = await deps.repository.getSession(id);
  if (existing && isVisibleTo(existing, ownerId)) {
    const { header, serverRevision } = await freshenLocalCopy(deps, existing, ownerId);
    return { header, baseRevision: Math.max(header.revision, serverRevision ?? 0) };
  }
  if (existing || ownerId === null) throw new RunHistoryError("not_found");
  const detail = await fetchServerDetail(deps, ownerId, id);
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
  return { header: copy, baseRevision: copy.revision };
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
  const { header, baseRevision } = await prepareEdit(deps, id, ownerId);
  if (header.status !== "finished") throw new RunHistoryError("not_finished");
  const now = deps.now();
  await deps.repository.mutateSession(id, (current) => {
    const next: Partial<RunSessionHeader> = {};
    if (title !== undefined && title !== current.title) next.title = title;
    if (note !== undefined && note !== current.note) next.note = note;
    if (feeling !== undefined && feeling !== current.feeling) next.feeling = feeling;
    if (Object.keys(next).length === 0) return null;
    return { ...next, revision: Math.max(current.revision, baseRevision) + 1, updatedAt: now };
  });
  if (header.ownerId !== null) {
    await deps.sync.queueUpsert(id);
    deps.requestSync();
  }
}

/**
 * Distance entered after a treadmill run (metres, null removes it): the summary is recomputed from the log. Refused
 * outside 10 m..100 km ("invalid_input") and above MAX_MANUAL_SPEED_KMH over the active time ("manual_distance_too_fast").
 */
export async function setManualDistance(deps: RunHistoryDeps, ownerId: string | null, id: string, meters: number | null): Promise<void> {
  if (meters !== null && !isManualDistanceInRange(meters)) {
    throw new RunHistoryError("invalid_input", "Distance out of range");
  }
  const { header, baseRevision } = await prepareEdit(deps, id, ownerId);
  if (header.status !== "finished") throw new RunHistoryError("not_finished");
  if (header.config.mode !== "treadmill") throw new RunHistoryError("not_treadmill");
  const records = await deps.repository.getRecords(id);
  const { summary } = replay(records, header.config, { manualDistanceM: meters });
  if (meters !== null && manualDistanceProblem(meters, summary.activeMs) === "too_fast") {
    throw new RunHistoryError("manual_distance_too_fast", "Average speed above the limit");
  }
  const now = deps.now();
  await deps.repository.mutateSession(id, (current) =>
    current.manualDistanceM === meters
      ? null
      : { manualDistanceM: meters, summary, revision: Math.max(current.revision, baseRevision) + 1, updatedAt: now },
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

/**
 * Gives the finished guest runs of this device (all of them, or only `ids`) to the account and queues their upload.
 * Returns how many.
 */
export async function attachGuestRuns(deps: RunHistoryDeps, userId: string, ids?: readonly string[]): Promise<number> {
  if (!userId) throw new RunHistoryError("invalid_input");
  const only = ids ? new Set(ids) : null;
  const guests = (await deps.repository.listSessions(null)).filter((header) => header.status === "finished" && (!only || only.has(header.id)));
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
 * the account part what the server holds. The account part is left out when the browser session is another account.
 */
export async function exportAllRuns(deps: RunHistoryDeps, ownerId: string | null): Promise<RunExport> {
  const headers = await deps.repository.listSessions(ownerId);
  const device: Array<{ header: RunSessionHeader; records: RunRecord[] }> = [];
  for (const header of headers) device.push({ header, records: await deps.repository.getRecords(header.id) });

  let account: unknown = null;
  let accountState: RunHistoryServerState = "signed_out";
  if (ownerId !== null) {
    const bodyTimeoutMs = deps.bodyTimeoutMs ?? EXPORT_BODY_TIMEOUT_MS;
    const answer = await serverRequest(deps, ownerId, "/api/running/export", "GET", "json", bodyTimeoutMs);
    if (answer?.status === 200 && answer.body !== null && answer.body !== undefined) {
      account = answer.body;
      accountState = "ok";
    } else {
      accountState = failureState(answer);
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
  /**
   * "deleted": the server copies are gone (tombstones); "failed": retry online (the device copies are deleted and
   * their deletions queued); "account_mismatch": the browser session is another account, NOTHING was deleted;
   * "signed_out": device only.
   */
  server: "deleted" | "failed" | "account_mismatch" | "signed_out";
  /** Runs left because they are being recorded (in this tab or another one). */
  skipped: number;
}

/**
 * Deletes every run of the account (or every guest run when signed out) on this device, and on the server when
 * signed in (DELETE /api/running/sessions). Runs of other accounts and guest runs (when signed in) are not touched.
 * Local runs of the account also get a deletion in the outbox, so that an upload still in flight cannot bring one back.
 * Runs being recorded are left alone. The server is asked first, with a deadline: when it answers that the browser
 * session is another account (409), nothing is deleted anywhere.
 */
export async function deleteAllRuns(deps: RunHistoryDeps, ownerId: string | null): Promise<DeleteAllResult> {
  let server: DeleteAllResult["server"] = "signed_out";
  if (ownerId !== null) {
    const answer = await serverRequest(deps, ownerId, "/api/running/sessions", "DELETE", "none");
    if (answer?.status === 409) return { deletedLocal: 0, server: "account_mismatch", skipped: 0 };
    server = answer && answer.status >= 200 && answer.status < 300 ? "deleted" : "failed";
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

/** Records of one run, by `${id}:${revision}:${algorithm}` (small: the traces themselves are not kept). */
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
 * the server list does not carry). Each run is replayed once per revision. Runs whose deletion waits in the outbox
 * do not count.
 */
export async function loadRunRecords(deps: Pick<RunHistoryDeps, "repository">, ownerId: string | null): Promise<RunRecordsResult> {
  const deleted = await pendingDeletionIds(deps.repository);
  const headers = (await deps.repository.listSessions(ownerId)).filter((header) => header.status === "finished" && !deleted.has(header.id));
  const parts: PersonalRecords[] = [];
  for (const header of headers) {
    const key = `${header.id}:${header.revision}:${RUN_ALGORITHM_VERSION}`;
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
