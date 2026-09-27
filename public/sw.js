// SahaFit service worker.
// - Everything goes to the network as before (pass-through), except:
//   * GET /_next/static/** : cache-first in STATIC_CACHE. These files are content-hashed (a new build uses new URLs),
//     so a cached copy is never stale; the cache is capped and kept across service worker updates. The cap evicts the
//     least recently USED files: a hit moves the entry to the end of the cache (re-put, at most once per
//     STATIC_TOUCH_INTERVAL_MS per file and worker), so the files every page needs (framework, fonts: their hash
//     never changes between deploys) are never the first evicted, and the files of old builds go first.
//   * navigations to /running(/...) and /{locale}/running(/...): network-first with a 4 s timeout, then the last copy
//     from PAGES_CACHE, so that the run screen still opens with a weak or no network (the run itself is stored in
//     IndexedDB by the page, never here). The cache key is the path without the query: the summary of a run opens as
//     /{locale}/running?run=<id>(&new=1) under the cached /{locale}/running shell, which reads the id on the client.
//   * navigations to /hiit(/...) and /{locale}/hiit(/...) (HIIT / Tabata timer): the same network-first strategy, so the
//     timer opens offline after a visit (the session itself lives in localStorage, never here). A session summary is
//     /{locale}/hiit?session=<id>(&new=1) under the cached /{locale}/hiit shell. A page reached through an in-app link
//     is fetched by the client router, not navigated: the page then asks this worker to fetch and keep its shell
//     (message {type: "cache-page", path}), for the pages listed in CACHE_ON_REQUEST only.
//   * a run detail /{locale}/running/<uuid> that is neither reachable nor cached (e.g. its id is brand new: a run
//     finished offline, or opened from the history offline): a tiny inline page (no external file, no text) that
//     moves the browser to /{locale}/running?run=<uuid>(&new=1) with location.replace. The cached shell of
//     /{locale}/running is NOT served under the detail URL: its server payload describes the /running route, so Next
//     would hydrate the wrong route for that URL (and another run's cached /running/<id> page carries that other id).
//     The redirect is only answered when that shell is cached (otherwise the navigation fails as before).
// - Never cached: /api/** (running sync included), authentication, other origins (map tiles), anything not GET.
// - Development hosts (localhost, LAN addresses) are never cached: their files are not content-hashed.
// - No reload logic: an update takes control silently and never reloads an open page (a run may be in progress).
// - A cached page stays in this browser profile only. It holds what the server rendered for that navigation (the
//   run itself is never in it), so it is only served when the network does not answer.

const CACHE_NAME = "1.3.1";
const STATIC_CACHE = "sahafit-static-v1";
const PAGES_CACHE = "sahafit-pages-v1";
const KEPT_CACHES = [CACHE_NAME, STATIC_CACHE, PAGES_CACHE];
const STATIC_MAX_ENTRIES = 300;
/** A static file hit moves to the end of the cache at most this often (each move is a write of the file). */
const STATIC_TOUCH_INTERVAL_MS = 60 * 60 * 1000;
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
const HIIT_PAGE = /^\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?hiit(?:\/|$)/;
/** Page shells a page may ask to keep (see the "message" listener): only paths matching one of these. */
const CACHE_ON_REQUEST = [HIIT_PAGE];
const MAX_REQUESTED_PATH_LENGTH = 200;
/** /{locale}/running/<uuid> (locale optional): the detail of one run. */
const RUN_DETAIL_PAGE = /^\/(?:([a-z]{2}(?:-[A-Z]{2})?)\/)?running\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\/?$/;
const DEV_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|.+\.local)$/;

// Install event - cache resources
self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(urlsToCache)));
});

/** Removes the oldest entries (Cache API keys keep insertion order; a hit re-puts its entry) above `max`. */
async function trimCache(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let index = 0; index < keys.length - max; index++) {
    await cache.delete(keys[index]);
  }
}

/** When each static file was last moved to the end of STATIC_CACHE by this worker (url -> ms). */
const staticTouchedAt = new Map();

/** LRU: re-putting a hit moves it after every other entry (put replaces the old entry and appends the new one). */
function touchStatic(event, cache, request, cached) {
  const now = Date.now();
  const last = staticTouchedAt.get(request.url);
  if (last !== undefined && now - last < STATIC_TOUCH_INTERVAL_MS) return;
  staticTouchedAt.set(request.url, now);
  event.waitUntil(cache.put(request, cached.clone()).catch(() => undefined));
}

async function cacheFirst(event) {
  const request = event.request;
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) {
    touchStatic(event, cache, request, cached);
    return cached;
  }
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

/**
 * Marker of a /hiit render made while the exercise library could not be read (app/[locale]/(app)/hiit/page.tsx): the
 * timer works with it, but its moves carry no exercise ids, so they would not be saved as exercises.
 */
const HIIT_MEDIA_UNAVAILABLE = 'data-hiit-media="unavailable"';

async function storePage(key, response) {
  const type = response.headers.get("content-type") || "";
  if (!response.ok || response.type !== "basic" || !type.includes("text/html")) return;
  const cache = await caches.open(PAGES_CACHE);
  // Such a render never replaces a complete copy; it is kept only when nothing is cached yet (better than no page offline)
  if (HIIT_PAGE.test(new URL(key.url).pathname)) {
    const body = await response.clone().text();
    if (body.includes(HIIT_MEDIA_UNAVAILABLE) && (await cache.match(key))) return;
  }
  await cache.put(key, response);
  await trimCache(PAGES_CACHE, PAGES_MAX_ENTRIES);
}

/**
 * Offline answer for a run detail that was never cached: a page that only moves the browser to the running shell
 * with the run id in the query (see the header). Null when the shell itself is not cached, or not a run detail.
 */
async function runDetailFallback(url) {
  const match = RUN_DETAIL_PAGE.exec(url.pathname);
  if (!match) return null;
  const shell = (match[1] ? "/" + match[1] : "") + "/running";
  const cachedShell = await caches.match(new Request(url.origin + shell), { cacheName: PAGES_CACHE });
  if (!cachedShell) return null;
  // Both parts are validated by the pattern (locale letters, hexadecimal uuid): nothing else reaches the script
  const target = shell + "?run=" + match[2].toLowerCase() + (url.searchParams.get("new") === "1" ? "&new=1" : "");
  const html =
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="robots" content="noindex"><title>SahaFit</title></head><body><script>location.replace(' +
    JSON.stringify(target) +
    ");</script></body></html>";
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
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
    // Nothing cached yet: wait for the network; if it fails, a run detail goes to the cached running shell
    try {
      return await network;
    } catch (error) {
      const fallback = await runDetailFallback(url);
      if (fallback) return fallback;
      throw error;
    }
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
  if (cacheable && request.mode === "navigate" && (RUNNING_PAGE.test(url.pathname) || HIIT_PAGE.test(url.pathname))) {
    event.respondWith(networkFirstPage(event, url));
    return;
  }

  event.respondWith(fetch(request));
});

/**
 * A page reached through an in-app link asks for its shell to be kept ({type: "cache-page", path}). Only same-origin
 * paths listed in CACHE_ON_REQUEST are fetched (never a URL chosen freely by a page), and only an HTML answer is stored.
 */
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "cache-page" || typeof data.path !== "string") return;
  if (data.path.length > MAX_REQUESTED_PATH_LENGTH || !data.path.startsWith("/") || data.path.startsWith("//")) return;
  let url;
  try {
    url = new URL(data.path, self.location.origin);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin || DEV_HOST.test(url.hostname)) return;
  if (!CACHE_ON_REQUEST.some((pattern) => pattern.test(url.pathname))) return;
  const key = pageKey(url);
  event.waitUntil(
    fetch(new Request(url.origin + url.pathname, { credentials: "same-origin", headers: { Accept: "text/html" } }))
      .then((response) => storePage(key, response))
      .catch(() => undefined),
  );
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

// Notifications (Web Push): the student alerts of coaches and admins, sent by the server with the site's VAPID key
// (src/features/push). The payload is {title, body, url, tag}; only a path of this site is ever opened.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const url = typeof data.url === "string" && data.url.startsWith("/") && !data.url.startsWith("//") ? data.url : "/";
  const tag = typeof data.tag === "string" && data.tag ? data.tag : undefined;
  event.waitUntil(
    self.registration.showNotification(typeof data.title === "string" && data.title ? data.title : "SahaFit", {
      body: typeof data.body === "string" ? data.body : "",
      icon: "/android-chrome-192x192.png",
      badge: "/android-chrome-192x192.png",
      tag,
      renotify: Boolean(tag),
      data: { url },
    }),
  );
});

// Tapping a notification brings SahaFit to the front on the page it points to (or opens it)
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.url) || "/";
  const target = new URL(path, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        return open
          .navigate(target)
          .then((client) => (client || open).focus())
          .catch(() => open.focus());
      }
      return self.clients.openWindow(target);
    }),
  );
});
