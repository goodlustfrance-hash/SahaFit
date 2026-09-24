/**
 * Asks the service worker to fetch and keep the shell of the current page (public/sw.js, message "cache-page"; only the
 * HIIT and running pages are accepted there). Best effort: nothing happens without a controlling worker.
 */
export function requestOfflineShell(path: string = window.location.pathname): void {
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "cache-page", path });
  } catch {
    // Caching is an extra: the page works without it
  }
}
