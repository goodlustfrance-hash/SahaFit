/**
 * Asks the page to check its BetterAuth session again. RunBackgroundServices owns the useSession hook and refetches
 * it (when the browser is online). Call it when a running request shows that the page's idea of the account is
 * stale: 409 ACCOUNT_MISMATCH (the cookie now belongs to another account, e.g. after a switch in another tab) or 401.
 * BetterAuth never refetches the session by itself on focus or across tabs.
 */

type Listener = () => void;

const listeners = new Set<Listener>();

export function requestSessionCheck(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      // A failing listener must not stop the others
    }
  }
}

export function onSessionCheckRequest(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
