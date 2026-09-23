/**
 * Tiny in-page signal: "the local runs changed" (a run started, finished, was recovered, deleted, edited or synced).
 * The background services listen to it to refresh the recovery banner and the history queries. It carries no data.
 */

type Listener = () => void;

const listeners = new Set<Listener>();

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
