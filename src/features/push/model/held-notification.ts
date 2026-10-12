/**
 * The page of a notification tapped during a run, kept for the small notice of ui/notification-navigation.tsx
 * ("New notification: your run goes on here"): it belongs to the run recording or paused when it came, and goes with
 * it. Once that run leaves recording / paused (finished, discarded, another run), the notice would say something false
 * on the summary and on every later page: it is dropped, and a later run never brings it back.
 */

/** What the notice needs of the run tracker (getRunTracker()). */
export interface RunPhaseSource {
  getSnapshot(): { phase: string; sessionId: string | null };
  subscribe(listener: () => void): () => void;
}

/** A run recording or paused lives in this page: a tapped notification does not take it off its screen. */
export const runInProgress = (snapshot: { phase: string }): boolean => snapshot.phase === "recording" || snapshot.phase === "paused";

/** External store for useSyncExternalStore: the held path, or null. */
export interface HeldNotification {
  getSnapshot(): string | null;
  subscribe(listener: () => void): () => void;
  /** Kept only while a run is in progress, for that run. */
  hold(path: string): void;
  clear(): void;
}

export function createHeldNotification(run: RunPhaseSource): HeldNotification {
  let held: { path: string; sessionId: string } | null = null;
  const listeners = new Set<() => void>();
  let stopRun: (() => void) | null = null;

  const current = () => {
    if (!held) return null;
    const snapshot = run.getSnapshot();
    return runInProgress(snapshot) && snapshot.sessionId === held.sessionId ? held.path : null;
  };
  const set = (next: typeof held) => {
    if (next?.path === held?.path && next?.sessionId === held?.sessionId) return;
    held = next;
    for (const listener of [...listeners]) listener();
  };
  // The run moved on (finish, discard, another run): the notice goes
  const check = () => {
    if (held && current() === null) set(null);
  };

  return {
    getSnapshot: current,

    subscribe(listener) {
      listeners.add(listener);
      if (!stopRun) {
        stopRun = run.subscribe(check);
        // A run ended while nobody listened: already read as gone (getSnapshot), only forgotten here
        if (held && current() === null) held = null;
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0 || !stopRun) return;
        stopRun();
        stopRun = null;
      };
    },

    hold(path) {
      const snapshot = run.getSnapshot();
      if (runInProgress(snapshot) && snapshot.sessionId) set({ path, sessionId: snapshot.sessionId });
    },

    clear: () => set(null),
  };
}
