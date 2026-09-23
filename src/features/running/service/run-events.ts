/**
 * Tiny in-page signal: "the local runs changed" (a run started, finished, was recovered, deleted, edited or synced).
 * The background services listen to it to refresh the recovery banner and the history queries. It carries no data.
 *
 * The other tabs of this browser share the same IndexedDB and Web Locks: broadcastRunsChanged() tells them (through a
 * BroadcastChannel, when it exists) that a run started or ended here, so that their "course en cours dans un autre
 * onglet" state follows. The message carries no data either.
 */

type Listener = () => void;

const listeners = new Set<Listener>();

const CHANNEL_NAME = "sahafit-running";
const RUNS_CHANGED = "runs_changed";

export function notifyRunDataChanged(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      // A failing listener must not stop the others (nor the tracker that notified)
    }
  }
}

export function subscribeRunDataChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let channel: BroadcastChannel | null | undefined;

/** One channel per page: a BroadcastChannel never receives its own messages, only those of the other tabs. */
function runsChannel(): BroadcastChannel | null {
  if (channel !== undefined) return channel;
  try {
    channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL_NAME);
  } catch {
    channel = null;
  }
  return channel;
}

/** Tells the other tabs that a run started, ended, was restored or deleted in this one. */
export function broadcastRunsChanged(): void {
  try {
    runsChannel()?.postMessage(RUNS_CHANGED);
  } catch {
    // Best effort: the other tabs also refresh when they become visible
  }
}

/** Called when another tab of this browser reports a change of its runs. */
export function subscribeOtherTabsRunsChanged(listener: Listener): () => void {
  const target = runsChannel();
  if (!target) return () => undefined;
  const onMessage = (event: MessageEvent) => {
    if (event.data !== RUNS_CHANGED) return;
    try {
      listener();
    } catch {
      // ignore
    }
  };
  target.addEventListener("message", onMessage);
  return () => target.removeEventListener("message", onMessage);
}
