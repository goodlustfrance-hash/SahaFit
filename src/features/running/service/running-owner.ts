/**
 * Who owns the runs shown and recorded on this device, even when the session cannot be checked.
 *
 * BetterAuth 1.2.9 settles useSession to { data: null, error } both for an HTTP error of /get-session (5xx, 429) and
 * for a network failure (its fetch wrapper turns a thrown fetch into Response.error(), status 0): an error is NOT an
 * answer. So:
 * - "signed out" only when the session request SUCCEEDED with no user;
 * - while the session is pending (at most SESSION_WAIT_MS, or not at all when the browser is offline) or failed:
 *   the last account confirmed on this device (kept in localStorage), which a failure never overwrites;
 * - pending or failed with nothing cached (first use on this device, or storage wiped): guest mode. A run recorded
 *   then is a guest run; it stays on the device and can be attached to the account later ("Courses faites sans
 *   compte"). If the session answers before the start, the tracker records the run for that account (see start()).
 * The page refetches a failed session when the network returns or the page becomes visible (RunBackgroundServices).
 *
 * This only decides whose LOCAL runs are shown and to whom a new local run belongs. Uploading still requires the
 * real server session (the sync client and the server check the signed-in account on every request).
 */

/** Longest wait for a pending session before falling back to the last known account. */
export const SESSION_WAIT_MS = 3_000;
export const RUNNING_OWNER_STORAGE_KEY = "sahafit.running.lastOwner";

export interface RunningOwner {
  /** False only during the first render and the short wait for a pending session. */
  known: boolean;
  ownerId: string | null;
  /**
   * "session": answered by the server; "cached": last account confirmed on this device (session pending or failed);
   * "fallback": session pending or failed and no account ever confirmed on this device (guest mode); "unknown".
   */
  source: "session" | "cached" | "fallback" | "unknown";
}

export interface OwnerInputs {
  mounted: boolean;
  sessionPending: boolean;
  /** The last session request failed (HTTP error or network failure): not an answer. */
  sessionFailed?: boolean;
  sessionUserId: string | null;
  /** The wait for a pending session is over (SESSION_WAIT_MS elapsed) or the browser is offline. */
  waitOver: boolean;
  /** Last account confirmed on this device: undefined when never stored, null for a guest. */
  cachedOwnerId: string | null | undefined;
}

/** True when the session request succeeded: its answer (a user, or none) is authoritative. */
export function sessionAnswered(inputs: Pick<OwnerInputs, "sessionPending" | "sessionFailed">): boolean {
  return !inputs.sessionPending && !inputs.sessionFailed;
}

export function resolveRunningOwner(inputs: OwnerInputs): RunningOwner {
  if (!inputs.mounted) return { known: false, ownerId: null, source: "unknown" };
  if (sessionAnswered(inputs)) return { known: true, ownerId: inputs.sessionUserId, source: "session" };
  // A failure answers nothing: no reason to wait longer for it
  if (!inputs.sessionFailed && !inputs.waitOver) return { known: false, ownerId: null, source: "unknown" };
  if (inputs.cachedOwnerId !== undefined) return { known: true, ownerId: inputs.cachedOwnerId, source: "cached" };
  return { known: true, ownerId: null, source: "fallback" };
}

/** Only an answered session is remembered: a failed or pending one never overwrites the last confirmed account. */
export function shouldCacheOwner(inputs: Pick<OwnerInputs, "mounted" | "sessionPending" | "sessionFailed">): boolean {
  return inputs.mounted && sessionAnswered(inputs);
}

/**
 * Account to sync as: only one the session request confirmed (a user, or null when it answered "signed out");
 * undefined while pending or failed, which never changes the sync account.
 */
export function confirmedSessionUser(session: { isPending: boolean; failed: boolean; userId: string | null }): string | null | undefined {
  return !session.isPending && !session.failed ? session.userId : undefined;
}

/** A failed session is fetched again at most this often (unless the network just came back). */
export const SESSION_RETRY_MIN_MS = 10_000;

/**
 * Whether to fetch the session again now: never while the browser says it is offline, and at most every
 * SESSION_RETRY_MIN_MS unless forced (the "online" event: the failure was most likely the network).
 */
export function sessionRetryDue(input: { online: boolean; now: number; lastRetryAt: number; force: boolean }): boolean {
  if (!input.online) return false;
  return input.force || input.now - input.lastRetryAt >= SESSION_RETRY_MIN_MS;
}

/** Reads the last confirmed account; any storage problem counts as "never stored". */
export function readCachedOwner(storage: Pick<Storage, "getItem"> | null): string | null | undefined {
  try {
    const raw = storage?.getItem(RUNNING_OWNER_STORAGE_KEY);
    if (raw === null || raw === undefined) return undefined;
    const parsed = JSON.parse(raw) as { ownerId?: unknown };
    return typeof parsed.ownerId === "string" ? parsed.ownerId : null;
  } catch {
    return undefined;
  }
}

export function writeCachedOwner(storage: Pick<Storage, "setItem"> | null, ownerId: string | null): void {
  try {
    storage?.setItem(RUNNING_OWNER_STORAGE_KEY, JSON.stringify({ ownerId }));
  } catch {
    // Private mode or full storage: the fallback simply becomes guest mode
  }
}
