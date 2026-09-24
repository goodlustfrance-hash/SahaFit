/**
 * Serializes the workout syncs asked by the HIIT screens. Several components can ask at the same moment (the summary
 * right after the finish, the "saved" event seen by every mounted listener): two syncs running together would both send
 * the same new session, and the server would refuse the second create. Here a request during a sync only schedules one
 * more pass after it (a session saved meanwhile is then sent too), never a parallel one.
 */
export interface SyncQueue {
  /** Runs `sync` now, or once more after the sync in progress. Never throws, never rejects. */
  request(sync: () => Promise<unknown> | unknown): void;
}

export function createSyncQueue(): SyncQueue {
  let running = false;
  let pending: (() => Promise<unknown> | unknown) | null = null;

  const run = (sync: () => Promise<unknown> | unknown) => {
    running = true;
    let result: Promise<unknown>;
    try {
      result = Promise.resolve(sync());
    } catch (error) {
      result = Promise.reject(error);
    }
    void result
      .catch(() => undefined)
      .then(() => {
        running = false;
        const next = pending;
        pending = null;
        if (next) run(next);
      });
  };

  return {
    request(sync) {
      if (running) {
        // The latest callback wins: it carries the latest signed-in session
        pending = sync;
        return;
      }
      run(sync);
    },
  };
}
