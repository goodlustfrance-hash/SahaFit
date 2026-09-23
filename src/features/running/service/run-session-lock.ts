import type { RunSessionHeader } from "../model/types";

/**
 * One writer per run, and one recording per browser, across its tabs and windows.
 *
 * Two tabs recording the same run would both number records from their own counter and overwrite each other's
 * records (key [sessionId, seq]). The tab that records a run holds a Web Lock named after it; another tab can
 * neither restore, finish nor delete that run while the lock is held. Its recovery banner does not offer it: it
 * reports it as "held elsewhere" (a run recording in another tab or window), and its tracker refuses to prepare or
 * start a second recording meanwhile (RunTrackerError "run_active_elsewhere"). A browser tab and the installed app
 * window share the lock manager of the origin on Android; iOS home-screen apps have their own storage.
 * Without the Web Locks API (old browsers) there is no cross-tab protection: the lock is always granted.
 */

export interface RunSessionLock {
  release(): void;
}

export interface RunSessionLocks {
  /** The lock, or null when another tab holds it. */
  acquire(sessionId: string): Promise<RunSessionLock | null>;
  /** Ids of the runs whose lock is held by any tab (this one included). Empty when unknown. */
  held(): Promise<Set<string>>;
}

const PREFIX = "sahafit-run:";

interface LockManagerLike {
  request(name: string, options: { ifAvailable: boolean }, callback: (lock: unknown) => Promise<void>): Promise<void>;
  query?(): Promise<{ held?: Array<{ name?: string }> }>;
}

const lockManager = (): LockManagerLike | null => {
  if (typeof navigator === "undefined") return null;
  const locks = (navigator as Navigator & { locks?: LockManagerLike }).locks;
  return locks && typeof locks.request === "function" ? locks : null;
};

const NOOP_LOCK: RunSessionLock = { release: () => undefined };

export function createWebRunSessionLocks(): RunSessionLocks {
  return {
    acquire(sessionId) {
      const manager = lockManager();
      if (!manager) return Promise.resolve(NOOP_LOCK);
      return new Promise<RunSessionLock | null>((resolve) => {
        let release: () => void = () => undefined;
        const held = new Promise<void>((done) => {
          release = done;
        });
        manager
          .request(`${PREFIX}${sessionId}`, { ifAvailable: true }, async (lock) => {
            if (!lock) {
              resolve(null);
              return;
            }
            resolve({ release });
            // The lock is held until release() (or until the page goes away)
            await held;
          })
          .catch(() => resolve(NOOP_LOCK));
      });
    },

    async held() {
      const manager = lockManager();
      if (!manager?.query) return new Set();
      try {
        const snapshot = await manager.query();
        const ids = (snapshot.held ?? [])
          .map((lock) => lock.name ?? "")
          .filter((name) => name.startsWith(PREFIX))
          .map((name) => name.slice(PREFIX.length));
        return new Set(ids);
      } catch {
        return new Set();
      }
    },
  };
}

let locks: RunSessionLocks | null = null;

export function getRunSessionLocks(): RunSessionLocks {
  if (!locks) locks = createWebRunSessionLocks();
  return locks;
}

/**
 * Splits unfinished runs: those this page may offer to resume ("unfinished"), and those another tab or window holds
 * ("heldElsewhere": being recorded there). The run this page records itself (`liveId`) is in neither.
 */
export function partitionUnfinished(
  headers: readonly RunSessionHeader[],
  held: ReadonlySet<string>,
  liveId: string | null,
): { unfinished: RunSessionHeader[]; heldElsewhere: RunSessionHeader[] } {
  const unfinished: RunSessionHeader[] = [];
  const heldElsewhere: RunSessionHeader[] = [];
  const seen = new Set<string>();
  for (const header of headers) {
    if (header.id === liveId || seen.has(header.id)) continue;
    seen.add(header.id);
    (held.has(header.id) ? heldElsewhere : unfinished).push(header);
  }
  const newestFirst = (a: RunSessionHeader, b: RunSessionHeader) => b.createdAt - a.createdAt;
  return { unfinished: unfinished.sort(newestFirst), heldElsewhere: heldElsewhere.sort(newestFirst) };
}
