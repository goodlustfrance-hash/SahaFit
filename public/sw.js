// SahaFit service worker.
// - Everything goes to the network as before (pass-through), except:
//   * GET /_next/static/** : cache-first in STATIC_CACHE. These files are content-hashed (a new build uses new URLs),
//     so a cached copy is never stale; the cache is capped and kept across service worker updates.
//   * navigations to /running(/...) and /{locale}/running(/...): network-first with a 4 s timeout, then the last copy
//     from PAGES_CACHE, so that the run screen still opens with a weak or no network (the run itself is stored in
//     IndexedDB by the page, never here).
// - Never cached: /api/** (running sync included), authentication, other origins (map tiles), anything not GET.
// - Development hosts (localhost, LAN addresses) are never cached: their files are not content-hashed.
// - No reload logic: an update takes control silently and never reloads an open page (a run may be in progress).
// - A cached page stays in this browser profile only. It holds what the server rendered for that navigation (the
//   run itself is never in it), so it is only served when the network does not answer.

const CACHE_NAME = "1.3.0";
const STATIC_CACHE = "sahafit-static-v1";
const PAGES_CACHE = "sahafit-pages-v1";
const KEPT_CACHES = [CACHE_NAME, STATIC_CACHE, PAGES_CACHE];
const STATIC_MAX_ENTRIES = 300;
const PAGES_MAX_ENTRIES = 20;
const NAVIGATION_TIMEOUT_MS = 4000;

const urlsToCache = [
  "/manifest.json",
  "/images/favicon-32x32.png",
  "/images/favicon-16x16.png",
  "/apple-touch-icon.png",
  "/android-chrome-192x192.png",
  "/android-chrome-512x512.png",
  "/logo.png",
];

const RUNNING_PAGE = /^\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?running(?:\/|$)/;
const DEV_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|.+\.local)$/;

// Install event - cache resources
self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(urlsToCache)));
});

/** Removes the oldest entries (Cache API keys keep insertion order) above `max`. */
async function trimCache(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let index = 0; index < keys.length - max; index++) {
    await cache.delete(keys[index]);
  }
}

async function cacheFirst(event) {
  const request = event.request;
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    // Stored in the background: the page gets the file as soon as it arrives
    event.waitUntil(
      cache
        .put(request, response.clone())
        .then(() => trimCache(STATIC_CACHE, STATIC_MAX_ENTRIES))
        .catch(() => undefined),
    );
  }
  return response;
}

/** Cache key of a page: its path only (the query string of a run page is not part of the page shell). */
function pageKey(url) {
  return new Request(url.origin + url.pathname);
}

async function storePage(key, response) {
  const type = response.headers.get("content-type") || "";
  if (!response.ok || response.type !== "basic" || !type.includes("text/html")) return;
  const cache = await caches.open(PAGES_CACHE);
  await cache.put(key, response);
  await trimCache(PAGES_CACHE, PAGES_MAX_ENTRIES);
}

function networkFirstPage(event, url) {
  const key = pageKey(url);
  const network = fetch(event.request);
  // The fresh copy is always stored when it arrives, even after the timeout answered from the cache
  event.waitUntil(network.then((response) => storePage(key, response.clone())).catch(() => undefined));
  const timeout = new Promise((resolve) => {
    setTimeout(resolve, NAVIGATION_TIMEOUT_MS, null);
  });
  return (async () => {
    const early = await Promise.race([network.catch(() => null), timeout]);
    if (early) return early;
    const cached = await caches.match(key, { cacheName: PAGES_CACHE });
    if (cached) return cached;
    // Nothing cached yet: wait for the network (or its error)
    return network;
  })();
}

// Fetch event
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (
    url.pathname === "/api" ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth") ||
    url.hostname !== self.location.hostname ||
    url.protocol === "chrome-extension:"
  ) {
    return;
  }

  const cacheable = !DEV_HOST.test(url.hostname);
  if (cacheable && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(event));
    return;
  }
  if (cacheable && request.mode === "navigate" && RUNNING_PAGE.test(url.pathname)) {
    event.respondWith(networkFirstPage(event, url));
    return;
  }

  event.respondWith(fetch(request));
});

// Activate event - clean up old caches (the static and pages caches are kept across versions)
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => Promise.all(cacheNames.filter((name) => !KEPT_CACHES.includes(name)).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});
