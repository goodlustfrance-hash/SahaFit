import { createRunSync } from "../sync/run-sync-client";
import { requestSessionCheck } from "./session-check";
import { getRunRepository } from "./run-storage";
import { notifyRunDataChanged } from "./run-events";

import type { RunSync, RunSyncRoundResult } from "../sync/run-sync-client";

/**
 * The page's sync client (sync/run-sync-client.ts) wired to the IndexedDB repository, fetch and the signed-in user.
 *
 * - The user id comes from RunBackgroundServices (BetterAuth useSession): only an account the session request
 *   confirmed (never a failed or pending one); until it is known, nothing is sent, and runs of another account on
 *   this device are never sent under the current one. A round refused with 401/409 asks the page to check its
 *   session again (requestSessionCheck): the cookie may belong to nobody or to another account now.
 * - requestRunSync() is fire-and-forget (single flight in the client); after each round a timer is set for the next
 *   op that becomes due (backoff), and the page is told that local runs may have changed (sync states).
 * - Never logs: failures are kept in the outbox and in the header syncState.
 */

let sync: RunSync | null = null;
let currentUserId: string | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let lastResult: RunSyncRoundResult | null = null;

/** Longest wait armed at once; the timer is simply re-armed after it fires. */
const MAX_TIMER_MS = 30 * 60_000;
/** Never faster than this, even when an op is already due (a failing op must not spin). */
const MIN_TIMER_MS = 1_000;

export function getRunSync(): RunSync {
  if (!sync) {
    sync = createRunSync({
      repository: getRunRepository(),
      // Late bound so that the global fetch is always the current one (and never called as a method of an object)
      fetch: (input, init) => fetch(input, init),
      now: () => Date.now(),
      currentUserId: () => currentUserId,
    });
  }
  return sync;
}

/** The signed-in account (null when signed out). Changing it re-arms the timer for that account's ops. */
export function setRunSyncUser(userId: string | null): void {
  if (userId === currentUserId) return;
  currentUserId = userId;
  if (retryTimer !== null) clearTimeout(retryTimer);
  retryTimer = null;
}

export function getRunSyncUser(): string | null {
  return currentUserId;
}

/** Result of the last completed round (null before the first one). */
export function getLastRunSyncResult(): RunSyncRoundResult | null {
  return lastResult;
}

function armTimer() {
  if (typeof window === "undefined") return;
  if (retryTimer !== null) clearTimeout(retryTimer);
  retryTimer = null;
  const next = getRunSync().nextAttemptAt();
  if (next === null || !currentUserId) return;
  const delay = Math.min(Math.max(next - Date.now(), MIN_TIMER_MS), MAX_TIMER_MS);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    requestRunSync();
  }, delay);
}

/** Starts a sync round now (or joins the running one). Never throws; the result lands in the headers. */
export function requestRunSync(): void {
  if (typeof window === "undefined" || !currentUserId) return;
  getRunSync()
    .syncNow()
    .then((result) => {
      lastResult = result;
      if (result.authRequired) requestSessionCheck();
    })
    .catch(() => {
      // Storage unavailable: nothing can be sent now, the next trigger retries
    })
    .finally(() => {
      armTimer();
      notifyRunDataChanged();
    });
}

/** Queues the upload of a finished run of an account (no-op for a guest run or a revision already sent). */
export async function queueRunUpload(sessionId: string): Promise<void> {
  try {
    await getRunSync().queueUpsert(sessionId);
  } catch {
    // Storage error: ensureRunUploadsQueued() queues it again at the next start of the page
  }
}

/**
 * Safety net at startup and at sign-in: every finished run of the account whose current revision was never
 * acknowledged gets an upload op (a crash between the finish and the queueing would otherwise leave it local forever).
 * Queuing an already queued revision changes nothing.
 */
export async function ensureRunUploadsQueued(userId: string): Promise<void> {
  try {
    const repository = getRunRepository();
    const headers = await repository.listSessions(userId);
    for (const header of headers) {
      if (header.status === "finished" && header.revision > header.syncedRevision) await getRunSync().queueUpsert(header.id);
    }
  } catch {
    // Storage unavailable: nothing to queue
  }
}
