// SahaFit service worker.
// - Requests it does not handle go to the browser untouched (no respondWith): images, fonts, data of client-side
//   navigations, other origins (map tiles), /api/** (running sync included), authentication, anything not GET.
//   Handled:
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
//     timer opens offline (the session itself lives in localStorage, never here). A session summary is
//     /{locale}/hiit?session=<id>(&new=1) under the cached /{locale}/hiit shell. A page reached through an in-app link
//     is fetched by the client router, not navigated: the page then asks this worker to fetch and keep its shell
//     (message {type: "cache-page", path}). A signed-in member's app also asks, in the background, for the timer of
//     their language to be ready before its first visit ({type: "prepare-offline", path}: fetched only when the kept
//     copy is missing or older than PREPARE_MAX_AGE_MS). For both messages, only the pages listed in
//     CACHE_ON_REQUEST are accepted, and the build files the page names (scripts, styles, fonts) are kept too, so it
//     opens offline without ever having been displayed on this device.
//   * a run detail /{locale}/running/<uuid> that is neither reachable nor cached (e.g. its id is brand new: a run
//     finished offline, or opened from the history offline): a tiny inline page (no external file, no text) that
//     moves the browser to /{locale}/running?run=<uuid>(&new=1) with location.replace. The cached shell of
//     /{locale}/running is NOT served under the detail URL: its server payload describes the /running route, so Next
//     would hydrate the wrong route for that URL (and another run's cached /running/<id> page carries that other id).
//     The redirect is only answered when that shell is cached.
//   * any other navigation: the network; without one, OFFLINE_PAGE (public/offline.html, kept at install: it says
//     so in the page's language and links to the timer and the run screen when they are kept). The files it shows
//     (PRECACHED) are answered from the install cache when the network fails.
// - Development hosts (localhost, LAN addresses) are never cached nor answered: their files are not content-hashed.
// - A page kept here never comes from a redirect (sign-up page of a visitor, expired session).
// - No reload logic: an update takes control silently and never reloads an open page (a run may be in progress).
// - A cached page stays in this browser profile only. It holds what the server rendered for that navigation (the
//   run itself is never in it), so it is only served when the network does not answer.
// - Notifications (Web Push) and the renewal of their subscription: see the end of the file.

const CACHE_NAME = "1.4.0";
const STATIC_CACHE = "sahafit-static-v1";
const PAGES_CACHE = "sahafit-pages-v1";
const KEPT_CACHES = [CACHE_NAME, STATIC_CACHE, PAGES_CACHE];
const STATIC_MAX_ENTRIES = 300;
/** A static file hit moves to the end of the cache at most this often (each move is a write of the file). */
const STATIC_TOUCH_INTERVAL_MS = 60 * 60 * 1000;
const PAGES_MAX_ENTRIES = 20;
const NAVIGATION_TIMEOUT_MS = 4000;
/** A kept page younger than this is not fetched again for "prepare-offline". */
const PREPARE_MAX_AGE_MS = 12 * 60 * 60 * 1000;
/** Build files kept at most for one requested page (a page names a few dozen). */
const PAGE_FILES_MAX = 80;
/** When a kept page was stored (ms), set on the stored copy. */
const STORED_AT_HEADER = "x-sahafit-stored-at";

const OFFLINE_PAGE = "/offline.html";
/** Kept at install in CACHE_NAME: the offline page and the images it may show. */
const urlsToCache = [
  OFFLINE_PAGE,
  "/images/favicon-32x32.png",
  "/images/favicon-16x16.png",
  "/apple-touch-icon.png",
  "/android-chrome-192x192.png",
  "/android-chrome-512x512.png",
  "/logo.png",
];
const PRECACHED = new Set(urlsToCache);

const RUNNING_PAGE = /^\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?running(?:\/|$)/;
const HIIT_PAGE = /^\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?hiit(?:\/|$)/;
/** Page shells a page may ask to keep (see the "message" listener): only paths matching one of these. */
const CACHE_ON_REQUEST = [HIIT_PAGE];
const MAX_REQUESTED_PATH_LENGTH = 200;
/** /{locale}/running/<uuid> (locale optional): the detail of one run. */
const RUN_DETAIL_PAGE = /^\/(?:([a-z]{2}(?:-[A-Z]{2})?)\/)?running\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\/?$/;
/**
 * Build files named in a page: "/_next/static/…" followed by a script, style or font extension (and the deployment
 * query some hosts add), inside an attribute or the page's inline data (where quotes are escaped: no backslash).
 */
const PAGE_FILE = /\/_next\/static\/[^"'\\\s()<>?#]+?\.(?:js|css|woff2)(?![\w-])(?:\?[^"'\\\s()<>#]*)?/g;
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

/**
 * Stores an HTML answer as the page of `key`, stamped with the time (STORED_AT_HEADER). Returns its HTML, or null when
 * it is not kept: an error, a redirect (sign-up page of a visitor, expired session), anything but a same-origin page.
 */
async function storePage(key, response) {
  const type = response.headers.get("content-type") || "";
  if (!response.ok || response.redirected || response.type !== "basic" || !type.includes("text/html")) return null;
  const cache = await caches.open(PAGES_CACHE);
  const body = await response.text();
  // Such a render never replaces a complete copy; it is kept only when nothing is cached yet (better than no page offline)
  if (HIIT_PAGE.test(new URL(key.url).pathname) && body.includes(HIIT_MEDIA_UNAVAILABLE) && (await cache.match(key))) return null;
  const headers = new Headers(response.headers);
  // The body is already decoded; the keys carry no header, so nothing may vary
  for (const name of ["content-encoding", "content-length", "vary"]) headers.delete(name);
  headers.set(STORED_AT_HEADER, String(Date.now()));
  await cache.put(key, new Response(body, { status: response.status, statusText: response.statusText, headers }));
  await trimCache(PAGES_CACHE, PAGES_MAX_ENTRIES);
  return body;
}

/**
 * Keeps the build files a page names (see PAGE_FILE) that STATIC_CACHE does not hold yet: a page kept without being
 * displayed here (in-app link, "prepare-offline") then finds its scripts, styles and fonts offline too.
 */
async function keepPageFiles(origin, html) {
  const files = [...new Set(html.match(PAGE_FILE) || [])].slice(0, PAGE_FILES_MAX);
  if (files.length === 0) return;
  const cache = await caches.open(STATIC_CACHE);
  for (const file of files) {
    const request = new Request(origin + file);
    if (await cache.match(request)) continue;
    try {
      const response = await fetch(request);
      if (response.ok && response.type === "basic") await cache.put(request, response);
    } catch {
      return; // The network is gone: the next request will complete the set
    }
  }
  await trimCache(STATIC_CACHE, STATIC_MAX_ENTRIES);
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

/** The offline page kept at install, or null (install cache cleared by the user). */
const offlinePage = () => caches.match(OFFLINE_PAGE, { cacheName: CACHE_NAME }).then((page) => page || null);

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
    // Nothing cached yet: wait for the network; if it fails, a run detail goes to the cached running shell, else the
    // offline page
    try {
      return await network;
    } catch (error) {
      const fallback = (await runDetailFallback(url)) || (await offlinePage());
      if (fallback) return fallback;
      throw error;
    }
  })();
}

/** Any other page: the network, else the offline page. */
async function networkOrOfflinePage(request) {
  try {
    return await fetch(request);
  } catch (error) {
    const offline = await offlinePage();
    if (offline) return offline;
    throw error;
  }
}

/** A file of the install cache (the offline page's images): the network first, so it is never stale online. */
async function networkOrPrecached(request, url) {
  try {
    return await fetch(request);
  } catch (error) {
    const kept = await caches.match(url.pathname, { cacheName: CACHE_NAME });
    if (kept) return kept;
    throw error;
  }
}

// Fetch event
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (
    url.origin !== self.location.origin ||
    url.pathname === "/api" ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth") ||
    DEV_HOST.test(url.hostname)
  ) {
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(event));
    return;
  }
  if (request.mode === "navigate") {
    const keptPage = RUNNING_PAGE.test(url.pathname) || HIIT_PAGE.test(url.pathname);
    event.respondWith(keptPage ? networkFirstPage(event, url) : networkOrOfflinePage(request));
    return;
  }
  if (PRECACHED.has(url.pathname) && !url.search) {
    event.respondWith(networkOrPrecached(request, url));
  }
  // Anything else: the browser's own request, untouched
});

/** The same-origin URL of a page a client asks to keep, or null (see the "message" listener). */
function requestedPage(path) {
  if (typeof path !== "string" || path.length > MAX_REQUESTED_PATH_LENGTH || !path.startsWith("/") || path.startsWith("//")) return null;
  let url;
  try {
    url = new URL(path, self.location.origin);
  } catch {
    return null;
  }
  if (url.origin !== self.location.origin || DEV_HOST.test(url.hostname)) return null;
  return CACHE_ON_REQUEST.some((pattern) => pattern.test(url.pathname)) ? url : null;
}

/** Fetches and keeps the page and its build files; with `onlyWhenOld`, nothing is fetched while the kept copy is recent. */
async function keepRequestedPage(url, onlyWhenOld) {
  const key = pageKey(url);
  if (onlyWhenOld) {
    const kept = await caches.match(key, { cacheName: PAGES_CACHE });
    const storedAt = kept ? Number(kept.headers.get(STORED_AT_HEADER)) : 0;
    if (storedAt && Date.now() - storedAt < PREPARE_MAX_AGE_MS) return;
  }
  // "manual": a redirect (visitor, expired session) is never followed, so never kept as this page
  const response = await fetch(new Request(key.url, { credentials: "same-origin", redirect: "manual", headers: { Accept: "text/html" } }));
  const html = await storePage(key, response);
  if (html) await keepPageFiles(url.origin, html);
}

/**
 * A page asks for a page to be kept: {type: "cache-page", path} (reached through an in-app link: fetched again) or
 * {type: "prepare-offline", path} (in the background: only when the kept copy is missing or old). Only same-origin
 * paths listed in CACHE_ON_REQUEST are fetched (never a URL chosen freely by a page), and only an HTML answer is stored.
 */
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || (data.type !== "cache-page" && data.type !== "prepare-offline")) return;
  const url = requestedPage(data.path);
  if (!url) return;
  event.waitUntil(keepRequestedPage(url, data.type === "prepare-offline").catch(() => undefined));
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
// (src/features/push). The payload is {title, body, url, tag}; only a page of this site is ever opened.

/** Message to a window of the site: go to `path` yourself (src/features/push/model/notification-navigation.ts). */
const NOTIFICATION_NAVIGATE = "notification-navigate";

/**
 * The page of this site a notification points to, resolved against the origin as a browser would: "/\evil.com" or
 * "//evil.com" lead to another site, so the origin is compared after resolving. Anything else is the site's root.
 */
function notificationTarget(value) {
  if (typeof value === "string") {
    try {
      const url = new URL(value, self.location.origin);
      if (url.origin === self.location.origin) return url;
    } catch {
      // not a URL: the root
    }
  }
  return new URL("/", self.location.origin);
}

const pathOf = (url) => url.pathname + url.search + url.hash;

/** The site's languages (locales/types.ts; service-worker.test.ts checks the list). */
const LOCALES = ["fr", "en", "es", "pt", "ru", "zh-CN", "ar"];
const LOCALE_PREFIX = new RegExp(`^/(?:${LOCALES.join("|")})(?=/|$)`);

/**
 * A page's pathname without its language: a notification may point to "/coach/alerts" while the window shows
 * "/fr/coach/alerts" (proxy.ts moves an address without a language to the one with it).
 */
const pageOf = (pathname) => pathname.replace(LOCALE_PREFIX, "") || "/";

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const url = pathOf(notificationTarget(data.url));
  const tag = typeof data.tag === "string" && data.tag ? data.tag : undefined;
  event.waitUntil(
    self.registration.showNotification(typeof data.title === "string" && data.title ? data.title : "SahaFit", {
      body: typeof data.body === "string" ? data.body : "",
      icon: "/android-chrome-192x192.png",
      // Android draws the badge as a white silhouette: a transparent image with the white logo
      badge: "/icons/badge-96.png",
      tag,
      renotify: Boolean(tag),
      data: { url },
    }),
  );
});

// Tapping a notification brings SahaFit to the front on the page it points to, and opens it when no window of the site
// is left. A window is never navigated by the worker: navigate() loads the page again, and a run recording in it would
// stop (src/features/running). With data.focusOnly (a run interrupted in the background,
// src/features/running/service/interruption-notice.ts) the window already on that page (else any window of the site) is
// only focused, as it is. Otherwise the window is focused and asked to go to the page itself
// (src/features/push/ui/notification-navigation.tsx: the Next router, or a link while a run is recording).
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = notificationTarget(data.url);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const own = windows.filter((client) => new URL(client.url).origin === self.location.origin);
      const onPage = own.find((client) => pageOf(new URL(client.url).pathname) === pageOf(target.pathname));
      if (data.focusOnly) {
        const page = onPage || own[0];
        return page ? page.focus() : self.clients.openWindow(target.href);
      }
      const open = onPage || own.find((client) => client.focused) || own[0];
      if (!open) return self.clients.openWindow(target.href);
      // Focus first, while the tap still allows it; the page moves (or not) once it is in front
      return Promise.resolve()
        .then(() => open.focus())
        .catch(() => undefined)
        .then(() => open.postMessage({ type: NOTIFICATION_NAVIGATE, path: pathOf(target) }));
    }),
  );
});

/** "BFx…" (base64url, the VAPID public key of /api/push/config) → bytes, for pushManager.subscribe. */
function base64UrlToBytes(value) {
  const base64 = (value + "=".repeat((4 - (value.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

// The push service renewed or dropped the subscription (expiry, mostly in Firefox): a new one is made with the same
// key and sent to the server with the member's cookie, as the notifications card does. The server forgets the old
// endpoint at its next "gone" answer. Without permission or session, nothing happens.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      let subscription = event.newSubscription;
      if (!subscription) {
        let key = event.oldSubscription && event.oldSubscription.options && event.oldSubscription.options.applicationServerKey;
        if (!key) {
          const config = await fetch("/api/push/config");
          const publicKey = config.ok ? (await config.json()).publicKey : null;
          if (typeof publicKey !== "string" || !publicKey) return;
          key = base64UrlToBytes(publicKey);
        }
        subscription = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      }
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });
    })().catch(() => undefined),
  );
});
