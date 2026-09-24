/**
 * One owner per HIIT session across the tabs and windows of this browser (same pattern as running's run-session-lock.ts).
 *
 * The tab that runs a session, or that took back an interrupted one, holds a Web Lock named after its id until the
 * session is finished or abandoned (or the page goes away). Another tab that finds the session in localStorage asks for
 * the lock without waiting: when it is held elsewhere, that tab neither pauses, rewrites, resumes nor finishes the stored
 * copy (a stale copy saved there would replace the full workout); it only reports "session in progress in another tab".
 * A browser tab and the installed app window share the lock manager of the origin on Android; iOS home-screen apps have
 * their own storage. Without the Web Locks API (old browsers) the lock is always granted: no cross-tab protection.
 */

export interface HiitRunLock {
  release(): void;
}

export interface HiitRunLocks {
  /**
   * The lock, or null when another tab holds it. The request reaches the browser synchronously (inside the call), so a
   * session stored right after start() is never granted to a tab that reads it later.
   */
  acquire(runId: string): Promise<HiitRunLock | null>;
  /** Ids of the sessions whose lock is held by any tab (this one included). Empty when unknown. */
  held(): Promise<Set<string>>;
}

const PREFIX = "sahafit-hiit:";

interface LockManagerLike {
  request(name: string, options: { ifAvailable: boolean }, callback: (lock: unknown) => Promise<void>): Promise<void>;
  query?(): Promise<{ held?: Array<{ name?: string }> }>;
}

const lockManager = (): LockManagerLike | null => {
  if (typeof navigator === "undefined") return null;
  const locks = (navigator as Navigator & { locks?: LockManagerLike }).locks;
  return locks && typeof locks.request === "function" ? locks : null;
};

const NOOP_LOCK: HiitRunLock = { release: () => undefined };

export function createWebHiitRunLocks(): HiitRunLocks {
  return {
    acquire(runId) {
      const manager = lockManager();
      if (!manager) return Promise.resolve(NOOP_LOCK);
      return new Promise<HiitRunLock | null>((resolve) => {
        let release: () => void = () => undefined;
        const held = new Promise<void>((done) => {
          release = done;
        });
        try {
          manager
            .request(`${PREFIX}${runId}`, { ifAvailable: true }, async (lock) => {
              if (!lock) {
                resolve(null);
                return;
              }
              resolve({ release });
              // The lock is held until release() (or until the page goes away)
              await held;
            })
            .catch(() => resolve(NOOP_LOCK));
        } catch {
          resolve(NOOP_LOCK);
        }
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

let locks: HiitRunLocks | null = null;

export function getHiitRunLocks(): HiitRunLocks {
  if (!locks) locks = createWebHiitRunLocks();
  return locks;
}
