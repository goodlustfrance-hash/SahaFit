import { outboxId } from "../storage/run-repository";
import { RUN_SYNC_LIMITS, RUN_SYNC_OWNER_HEADER, runSessionPayloadSchema, runSyncResponseSchema } from "./run-sync.schema";
import { buildSyncPayload } from "./build-sync-payload";

import type { OutboxOp, RunRepository } from "../storage/run-repository";
import type { RunRecord, RunSessionHeader } from "../model/types";
import type { RunSessionPayload, RunSyncDeletion, RunSyncResult } from "./run-sync.schema";

/**
 * Uploads finished runs and deletions queued in the IndexedDB outbox.
 *
 * - Single flight: a call while a round is running returns the same promise.
 * - Only ops whose ownerId is the signed-in account are sent: runs recorded under another account on this
 *   device are never uploaded under this one. Guest runs (ownerId null) are never queued.
 * - The account is checked again before each run is built and right before each request: when the signed-in
 *   account changed during the round (the cookies now belong to another account), the round stops and the ops
 *   are kept untouched. Each request also names its account (X-Run-Owner) so that the server refuses it (409)
 *   when its session is another account, e.g. after an account switch in another tab.
 * - Backoff per op after a failure: 5 s, 15 s, 1 min, 5 min, 15 min, then 30 min, ±20 % jitter.
 * - 401 (or 409, the server session is another account): ops are kept, headers show "auth_required", the round
 *   stops, and nextAttemptAt() reports nothing due until the signed-in account changes, a later request is
 *   accepted or resumeAfterSignIn() is called (a retry timer would otherwise send a 401 every second).
 * - Offline (fetch throws) or no answer within the request timeout (60 s by default: a stalled connection must
 *   never hold the single flight forever): ops are kept with their backoff, the round stops.
 * - Results: ok/unchanged → syncedRevision = sent revision ("synced" when nothing newer is pending);
 *   deleted → the local copy is purged; not_found/invalid → "error" and a 30 min backoff, and an invalid op
 *   stops being retried after 5 attempts (a new revision of the run makes it eligible again). A run too large
 *   for one request (> 4 MB even gzipped) is parked the same way.
 * - An op is removed or rescheduled only if it still holds the revision that was sent (a newer revision queued
 *   meanwhile, by this tab or another one, stays as it is): the check and the write are one IndexedDB transaction.
 * - Deletions go first; runs are built one at a time (replay of their log) and sent by at most 3 and about 1 MB
 *   of JSON, gzipped above 32 KB when CompressionStream exists (the server limit is 4 MB per request).
 */

export interface RunSyncDeps {
  repository: RunRepository;
  fetch: typeof fetch;
  now(): number;
  currentUserId(): string | null;
  /** [0, 1) source for the backoff jitter. Default Math.random. */
  random?: () => number;
  /** Default "/api/running/sync". */
  endpoint?: string;
  /** Default buildSyncPayload (replays the log with the engine). */
  buildPayload?: (header: RunSessionHeader, records: RunRecord[]) => RunSessionPayload;
  /** Gzip large bodies when CompressionStream exists. Default true. */
  compress?: boolean;
  /** A request (answer body included) that takes longer is abandoned as a network failure. Default 60 s. */
  requestTimeoutMs?: number;
}

export interface RunSyncRoundResult {
  /** Ops acknowledged by the server (ok, unchanged or deleted). */
  sent: number;
  /** Ops that failed in this round and were rescheduled. */
  failed: number;
  authRequired: boolean;
}

export interface RunSync {
  syncNow(): Promise<RunSyncRoundResult>;
  /**
   * Queues the upload of the current revision of a finished run of an account (no-op for guest runs, unfinished
   * runs and runs whose revision is already acknowledged). Call it after every change that bumps the revision.
   */
  queueUpsert(sessionId: string): Promise<void>;
  /** Deletes the local run at once and, for a run of an account, queues the server deletion (revision + 1). */
  queueDelete(sessionId: string): Promise<void>;
  /**
   * Earliest time an op of the signed-in account can be retried, from the last outbox read; null when none, and
   * null after a 401/409 until the account changes, a request is accepted again or resumeAfterSignIn() is called.
   */
  nextAttemptAt(): number | null;
  /** Call after a sign-in: ops held back by a 401/409 are reported as due again by nextAttemptAt(). */
  resumeAfterSignIn(): void;
}

export const SYNC_BACKOFF_MS = [5_000, 15_000, 60_000, 5 * 60_000, 15 * 60_000, 30 * 60_000] as const;
export const SYNC_MAX_BACKOFF_MS = 30 * 60_000;
export const SYNC_BACKOFF_JITTER = 0.2;
/** An op the server keeps refusing as invalid is parked after this many attempts. */
export const SYNC_MAX_INVALID_ATTEMPTS = 5;
/**
 * Default request timeout. Generous because one request may carry up to 4 MB on a slow uplink and the server may
 * spend up to 30 s in one write; a request abandoned after the server stored it is answered "unchanged" on retry.
 */
export const SYNC_REQUEST_TIMEOUT_MS = 60_000;
/** Sessions are grouped in one request while their JSON stays below this size. */
const BATCH_SOFT_LIMIT_BYTES = 1024 * 1024;
/** Bodies above this size are gzipped when possible. */
const COMPRESS_THRESHOLD_BYTES = 32 * 1024;

export const SYNC_ERROR = {
  network: "network",
  auth: "auth_required",
  accountMismatch: "account_mismatch",
  invalid: "invalid",
  notFound: "not_found",
  tooLarge: "too_large",
  server: "server_error",
  badResponse: "bad_response",
  missingResult: "missing_result",
} as const;

/** Errors that the same data will always get again: retried a few times, then parked until a new revision. */
const PARKED_ERRORS = new Set<string>([SYNC_ERROR.invalid, SYNC_ERROR.tooLarge]);

/** True for an op that will not be retried until a new revision is queued. */
export function isParked(op: OutboxOp): boolean {
  return op.lastError !== null && PARKED_ERRORS.has(op.lastError) && op.attempts >= SYNC_MAX_INVALID_ATTEMPTS;
}

export function backoffDelay(attempts: number, random: () => number): number {
  const base = SYNC_BACKOFF_MS[Math.min(Math.max(attempts, 1), SYNC_BACKOFF_MS.length) - 1];
  const jitter = 1 + (random() * 2 - 1) * SYNC_BACKOFF_JITTER;
  return Math.round(base * jitter);
}

const textEncoder = new TextEncoder();
const byteLength = (text: string) => textEncoder.encode(text).byteLength;

class RequestTimeoutError extends Error {
  constructor() {
    super("The sync request timed out");
    this.name = "RequestTimeoutError";
  }
}

/** Aborts the request and rejects `expired` after `ms`, so that a stalled connection never holds a round forever. */
function startDeadline(ms: number) {
  const controller = typeof AbortController === "undefined" ? null : new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller?.abort();
      reject(new RequestTimeoutError());
    }, ms);
  });
  // Raced against fetch and json(): nobody may be listening any more when it fires
  expired.catch(() => undefined);
  return {
    signal: controller?.signal,
    expired,
    clear() {
      if (timer !== null) clearTimeout(timer);
    },
  };
}

async function gzip(text: string): Promise<ArrayBuffer | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
    return await new Response(stream).arrayBuffer();
  } catch {
    return null;
  }
}

interface PreparedSession {
  op: OutboxOp;
  json: string;
  bytes: number;
}

type RequestOutcome =
  | { kind: "results"; results: RunSyncResult[] }
  | { kind: "network" }
  | { kind: "auth"; error: string }
  /** The signed-in account changed before the request left: nothing was sent. */
  | { kind: "account_changed" }
  | { kind: "too_large" }
  | { kind: "invalid" }
  | { kind: "server"; error: string };

export function createRunSync(deps: RunSyncDeps): RunSync {
  const { repository } = deps;
  // Called unbound: window.fetch throws "Illegal invocation" when called as a method of another object
  const fetchImpl = deps.fetch;
  const random = deps.random ?? Math.random;
  const endpoint = deps.endpoint ?? "/api/running/sync";
  const buildPayload = deps.buildPayload ?? buildSyncPayload;
  const compress = deps.compress ?? true;
  const requestTimeoutMs = deps.requestTimeoutMs ?? SYNC_REQUEST_TIMEOUT_MS;

  let inFlight: Promise<RunSyncRoundResult> | null = null;
  let cachedNextAttemptAt: number | null = null;
  /** Account whose last request got a 401/409: its ops are not reported as due until this is cleared. */
  let authBlockedUserId: string | null = null;

  const refreshNextAttempt = (ops: OutboxOp[]) => {
    const userId = deps.currentUserId();
    let next: number | null = null;
    for (const op of ops) {
      if (op.ownerId !== userId || isParked(op)) continue;
      if (next === null || op.nextAttemptAt < next) next = op.nextAttemptAt;
    }
    cachedNextAttemptAt = next;
  };

  const reloadNextAttempt = async () => refreshNextAttempt(await repository.listOutbox());

  /**
   * Reschedules an op after a failure, only if it still holds the revision that was tried (checked in the same
   * transaction as the write: a newer revision queued meanwhile keeps its own attempts and is never parked by them).
   */
  const reschedule = async (op: OutboxOp, error: string, options: { long?: boolean } = {}) => {
    const attempts = op.attempts + 1;
    const delay = backoffDelay(options.long ? SYNC_BACKOFF_MS.length : attempts, random);
    await repository.updateOutbox(op.id, { attempts, nextAttemptAt: deps.now() + delay, lastError: error }, op.revision);
  };

  const findOp = async (id: string) => (await repository.listOutbox()).find((candidate) => candidate.id === id) ?? null;

  /** Removes the op unless a newer revision was queued while the request was in flight (one transaction). */
  const completeOp = (op: OutboxOp) => repository.removeOutbox(op.id, op.revision);

  const setSyncState = (sessionId: string, patch: Pick<RunSessionHeader, "syncState" | "syncError">) =>
    repository.mutateSession(sessionId, (header) => {
      // A newer revision acknowledged or pending elsewhere is never downgraded to an older error
      if (patch.syncState !== "synced" && header.syncedRevision >= header.revision) return null;
      return patch;
    });

  const markSynced = (sessionId: string, sentRevision: number) =>
    repository.mutateSession(sessionId, (header) => {
      const syncedRevision = Math.max(header.syncedRevision, sentRevision);
      const synced = syncedRevision >= header.revision;
      return { syncedRevision, syncState: synced ? "synced" : "pending", syncError: null };
    });

  const purgeSession = async (sessionId: string) => {
    await repository.deleteSession(sessionId);
    const ops = await repository.listOutbox();
    for (const op of ops) if (op.sessionId === sessionId) await repository.removeOutbox(op.id);
  };

  const send = async (userId: string, sessions: PreparedSession[], deletions: OutboxOp[]): Promise<RequestOutcome> => {
    const deletionBody: RunSyncDeletion[] = deletions.map((op) => ({ id: op.sessionId, revision: op.revision }));
    const body = `{"sessions":[${sessions.map((session) => session.json).join(",")}],"deletions":${JSON.stringify(deletionBody)}}`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      // The server answers 409 when its session is another account (encoded: a header value is Latin-1 only)
      [RUN_SYNC_OWNER_HEADER]: encodeURIComponent(userId),
    };
    let requestBody: string | ArrayBuffer = body;
    let size = byteLength(body);
    if (compress && size > COMPRESS_THRESHOLD_BYTES) {
      const compressed = await gzip(body);
      if (compressed) {
        requestBody = compressed;
        size = compressed.byteLength;
        headers["Content-Encoding"] = "gzip";
      }
    }
    if (size > RUN_SYNC_LIMITS.maxBodyBytes) return { kind: "too_large" };
    // The request leaves with the cookies of whoever is signed in NOW: never send these ops under another account
    // (no await between this check and fetch)
    const ops = [...sessions.map((session) => session.op), ...deletions];
    if (deps.currentUserId() !== userId || ops.some((op) => op.ownerId !== userId)) return { kind: "account_changed" };

    const deadline = startDeadline(requestTimeoutMs);
    try {
      let response: Response;
      try {
        const request = fetchImpl(endpoint, { method: "POST", headers, body: requestBody, credentials: "same-origin", signal: deadline.signal });
        // Raced as well: a fetch that ignores the abort signal must not hold the round either
        response = await Promise.race([request, deadline.expired]);
      } catch {
        return { kind: "network" };
      }
      if (response.status === 401) return { kind: "auth", error: SYNC_ERROR.auth };
      if (response.status === 409) return { kind: "auth", error: SYNC_ERROR.accountMismatch };
      if (response.status === 413) return { kind: "too_large" };
      if (response.status === 400) return { kind: "invalid" };
      if (!response.ok) return { kind: "server", error: SYNC_ERROR.server };
      let data: unknown;
      try {
        data = await Promise.race([response.json(), deadline.expired]);
      } catch (error) {
        // An answer that stops arriving is a network failure (the server may have stored it: the retry is idempotent)
        return error instanceof RequestTimeoutError ? { kind: "network" } : { kind: "server", error: SYNC_ERROR.badResponse };
      }
      const parsed = runSyncResponseSchema.safeParse(data);
      if (!parsed.success) return { kind: "server", error: SYNC_ERROR.badResponse };
      return { kind: "results", results: parsed.data.results };
    } finally {
      deadline.clear();
    }
  };

  /** Applies one server result to its op; returns true when the op is done. */
  const applyResult = async (op: OutboxOp, result: RunSyncResult): Promise<boolean> => {
    if (op.kind === "upsert") {
      switch (result.status) {
        case "ok":
        case "unchanged":
          await markSynced(op.sessionId, op.revision);
          await completeOp(op);
          return true;
        case "deleted":
          await purgeSession(op.sessionId);
          return true;
        case "not_found":
          await setSyncState(op.sessionId, { syncState: "error", syncError: SYNC_ERROR.notFound });
          await reschedule(op, SYNC_ERROR.notFound, { long: true });
          return false;
        case "invalid":
          await setSyncState(op.sessionId, { syncState: "error", syncError: SYNC_ERROR.invalid });
          await reschedule(op, SYNC_ERROR.invalid, { long: true });
          return false;
      }
    }
    switch (result.status) {
      case "ok":
      case "unchanged":
      case "deleted":
        // The local copy is normally gone already; purge again in case a crash left it behind
        await purgeSession(op.sessionId);
        return true;
      case "not_found":
        await reschedule(op, SYNC_ERROR.notFound, { long: true });
        return false;
      case "invalid":
        await reschedule(op, SYNC_ERROR.invalid, { long: true });
        return false;
    }
    return false;
  };

  /** Builds and checks the upload of one op; null when there is nothing to send now. */
  const prepare = async (
    op: OutboxOp,
    userId: string,
    pendingDeletes: ReadonlySet<string>,
    outcome: RunSyncRoundResult,
  ): Promise<PreparedSession | null> => {
    // A run scheduled for deletion is never uploaded again; an op without its run has nothing to send
    const header = pendingDeletes.has(op.sessionId) ? null : await repository.getSession(op.sessionId);
    if (!header) {
      await repository.removeOutbox(op.id);
      return null;
    }
    if (header.ownerId !== userId || header.status !== "finished") return null;
    let payload: RunSessionPayload;
    try {
      payload = buildPayload(header, await repository.getRecords(op.sessionId));
    } catch {
      await setSyncState(op.sessionId, { syncState: "error", syncError: SYNC_ERROR.invalid });
      await reschedule(op, SYNC_ERROR.invalid, { long: true });
      outcome.failed++;
      return null;
    }
    // The op may hold an older revision than the header: what is sent is the header's current revision. Like a
    // queueUpsert, a new revision starts with no failures. Conditional: a newer op queued meanwhile is left as it is
    let sentOp: OutboxOp = op;
    if (payload.revision !== op.revision) {
      sentOp = { ...op, revision: payload.revision, attempts: 0, lastError: null };
      await repository.updateOutbox(op.id, { revision: payload.revision, attempts: 0, lastError: null }, op.revision);
    }
    if (!runSessionPayloadSchema.safeParse(payload).success) {
      await setSyncState(op.sessionId, { syncState: "error", syncError: SYNC_ERROR.invalid });
      await reschedule(sentOp, SYNC_ERROR.invalid, { long: true });
      outcome.failed++;
      return null;
    }
    const json = JSON.stringify(payload);
    return { op: sentOp, json, bytes: byteLength(json) };
  };

  const round = async (): Promise<RunSyncRoundResult> => {
    const outcome: RunSyncRoundResult = { sent: 0, failed: 0, authRequired: false };
    const finish = async () => {
      await reloadNextAttempt();
      return outcome;
    };
    const userId = deps.currentUserId();
    if (!userId) return finish();
    // A 401/409 only holds back the account it was answered for
    if (authBlockedUserId !== null && authBlockedUserId !== userId) authBlockedUserId = null;
    const now = deps.now();
    const ops = await repository.listOutbox();
    const mine = ops.filter((op) => op.ownerId === userId && !isParked(op));
    const pendingDeletes = new Set(mine.filter((op) => op.kind === "delete").map((op) => op.sessionId));
    const due = mine.filter((op) => op.nextAttemptAt <= now);

    /** Sends one request and applies its results; returns false when the round must stop (401, offline, account changed). */
    const dispatch = async (sessions: PreparedSession[], deletions: OutboxOp[], upsertsLeft: OutboxOp[]): Promise<boolean> => {
      const ops = [...sessions.map((session) => session.op), ...deletions];
      const response = await send(userId, sessions, deletions);
      // Nothing was sent: the ops stay exactly as they are, for their own account
      if (response.kind === "account_changed") return false;
      if (response.kind === "auth") {
        outcome.authRequired = true;
        authBlockedUserId = userId;
        for (const op of [...sessions.map((session) => session.op), ...upsertsLeft]) {
          await setSyncState(op.sessionId, { syncState: "auth_required", syncError: response.error });
        }
        return false;
      }
      if (response.kind === "network") {
        for (const op of ops) await reschedule(op, SYNC_ERROR.network);
        outcome.failed += ops.length;
        return false;
      }
      // The server accepted this account's session again
      if (response.kind === "results" && authBlockedUserId === userId) authBlockedUserId = null;
      if (response.kind !== "results") {
        const error = response.kind === "server" ? response.error : response.kind === "too_large" ? SYNC_ERROR.tooLarge : SYNC_ERROR.invalid;
        const long = response.kind === "too_large" || response.kind === "invalid";
        for (const op of ops) {
          if (long && op.kind === "upsert") await setSyncState(op.sessionId, { syncState: "error", syncError: error });
          await reschedule(op, error, { long });
        }
        outcome.failed += ops.length;
        return true;
      }
      for (const op of ops) {
        const kind = op.kind === "upsert" ? "session" : "deletion";
        const result = response.results.find((candidate) => candidate.kind === kind && candidate.id === op.sessionId);
        if (!result) {
          await reschedule(op, SYNC_ERROR.missingResult);
          outcome.failed++;
        } else if (await applyResult(op, result)) {
          outcome.sent++;
        } else {
          outcome.failed++;
        }
      }
      return true;
    };

    // Deletions first, in their own requests (tiny, never held back by a large run)
    const deletions = due.filter((op) => op.kind === "delete");
    const upserts = due.filter((op) => op.kind === "upsert");
    for (let index = 0; index < deletions.length; index += RUN_SYNC_LIMITS.maxDeletionsPerRequest) {
      const chunk = deletions.slice(index, index + RUN_SYNC_LIMITS.maxDeletionsPerRequest);
      if (!(await dispatch([], chunk, upserts))) return finish();
    }

    // Then the runs, built one at a time and sent by at most 3 and about 1 MB of JSON (a larger run goes alone),
    // so that memory stays bounded after a long time offline
    let batch: PreparedSession[] = [];
    let batchBytes = 0;
    for (let index = 0; index < upserts.length; index++) {
      // Another account signed in meanwhile: stop before building (and later sending) anything more
      if (deps.currentUserId() !== userId) return finish();
      const session = await prepare(upserts[index], userId, pendingDeletes, outcome);
      if (!session) continue;
      const fits = batch.length < RUN_SYNC_LIMITS.maxSessionsPerRequest && batchBytes + session.bytes <= BATCH_SOFT_LIMIT_BYTES;
      if (batch.length > 0 && !fits) {
        if (!(await dispatch(batch, [], [session.op, ...upserts.slice(index + 1)]))) return finish();
        batch = [];
        batchBytes = 0;
      }
      batch.push(session);
      batchBytes += session.bytes;
    }
    if (batch.length > 0) await dispatch(batch, [], []);
    return finish();
  };

  return {
    syncNow() {
      if (!inFlight) {
        inFlight = round().finally(() => {
          inFlight = null;
        });
      }
      return inFlight;
    },

    async queueUpsert(sessionId) {
      const header = await repository.getSession(sessionId);
      // Guest runs stay on the device until they are attached to an account; only finished runs are uploaded
      if (!header || header.ownerId === null || header.status !== "finished") return;
      if (header.revision <= header.syncedRevision) return;
      const id = outboxId("upsert", sessionId);
      const existing = await findOp(id);
      // Queuing the same revision again changes nothing (its attempts and backoff are kept)
      if (existing && existing.revision === header.revision) return;
      const now = deps.now();
      // A new revision is a new chance: attempts and backoff start again
      await repository.enqueue({
        id,
        kind: "upsert",
        sessionId,
        ownerId: header.ownerId,
        revision: header.revision,
        attempts: 0,
        nextAttemptAt: now,
        lastError: null,
        createdAt: existing?.createdAt ?? now,
      });
      await repository.mutateSession(sessionId, () => ({ syncState: "pending", syncError: null }));
      await reloadNextAttempt();
    },

    async queueDelete(sessionId) {
      const header = await repository.getSession(sessionId);
      if (!header) return;
      if (header.ownerId !== null) {
        // The tombstone lives in the outbox only; the server keeps its own so an old copy never comes back
        const now = deps.now();
        await repository.enqueue({
          id: outboxId("delete", sessionId),
          kind: "delete",
          sessionId,
          ownerId: header.ownerId,
          revision: header.revision + 1,
          attempts: 0,
          nextAttemptAt: now,
          lastError: null,
          createdAt: now,
        });
        await repository.removeOutbox(outboxId("upsert", sessionId));
      }
      await repository.deleteSession(sessionId);
      await reloadNextAttempt();
    },

    nextAttemptAt() {
      if (authBlockedUserId !== null) {
        if (deps.currentUserId() === authBlockedUserId) return null;
        // Another account (or none) since the 401: the block does not apply to it
        authBlockedUserId = null;
      }
      return cachedNextAttemptAt;
    },

    resumeAfterSignIn() {
      authBlockedUserId = null;
    },
  };
}
