import path from "path";
import { readFileSync } from "fs";

import { afterEach, describe, expect, it, vi } from "vitest";
import { locales } from "locales/types";

import { NOTIFICATION_NAVIGATE_MESSAGE } from "@/features/push/model/notification-navigation";

/** public/sw.js run against in-memory caches and a fake network (node environment). */

type Handler = (event: unknown) => void;

const ORIGIN = "https://saha-fit.com";
const RUN_ID = "3f2b8c1e-8a4e-4c1b-9b7e-0d6a3c2f1e5a";

/** Like the Cache API, a path is resolved against the worker's origin. */
const cacheKey = (request: Request | string) => (typeof request === "string" ? new URL(request, ORIGIN).href : request.url);

/** Cache API order: put() removes the previous entry for the key and appends the new one; keys() is in that order. */
class FakeCache {
  entries = new Map<string, Response>();
  puts = 0;
  async match(request: Request | string) {
    return this.entries.get(cacheKey(request))?.clone();
  }
  async put(request: Request | string, response: Response) {
    const key = cacheKey(request);
    this.puts++;
    this.entries.delete(key);
    this.entries.set(key, response);
  }
  async keys() {
    return [...this.entries.keys()].map((url) => new Request(url));
  }
  async delete(request: Request | string) {
    return this.entries.delete(cacheKey(request));
  }
  /** Install: each file is "downloaded" as `kept:<path>`. */
  async addAll(requests: string[]) {
    for (const request of requests) await this.put(request, new Response(`kept:${request}`, { status: 200, headers: { "content-type": "text/html" } }));
  }
}

/** A same-origin response ("basic"), clones included. */
class BasicResponse extends Response {
  get type(): ResponseType {
    return "basic";
  }
  clone(): Response {
    const copy = super.clone();
    Object.setPrototypeOf(copy, BasicResponse.prototype);
    return copy;
  }
}
const basic = (response: Response) => Object.setPrototypeOf(response, BasicResponse.prototype) as Response;
const html = (body: string) => basic(new Response(`<html>${body}</html>`, { status: 200, headers: { "content-type": "text/html" } }));

afterEach(() => {
  vi.useRealTimers();
});

function loadServiceWorker({ hostname = "saha-fit.com" }: { hostname?: string } = {}) {
  /**
   * `pages`: HTML body answered for a URL (default: the URL itself); `redirects`: URLs answered with a redirect;
   * `posts`: bodies sent with POST; `pushKey`: what /api/push/config answers.
   */
  const network = {
    online: true,
    requests: [] as string[],
    pages: new Map<string, string>(),
    redirects: new Set<string>(),
    posts: [] as Array<{ url: string; body: string }>,
    pushKey: "BAAQ" as string | null,
  };
  const subscribed: Array<{ applicationServerKey: unknown }> = [];
  /** Notifications shown by the worker (push). */
  const shown: Array<{ title: string; options: { data?: { url?: string } } }> = [];
  /** Open windows of the browser (clients.matchAll) and the URLs opened by the worker. */
  const windows: FakeWindow[] = [];
  const opened: string[] = [];
  const handlers: Record<string, Handler> = {};
  const stores = new Map<string, FakeCache>();
  const store = (name: string) => {
    if (!stores.has(name)) stores.set(name, new FakeCache());
    return stores.get(name)!;
  };
  const caches = {
    open: async (name: string) => store(name),
    async match(request: Request, options?: { cacheName?: string }) {
      const names = options?.cacheName ? [options.cacheName] : [...stores.keys()];
      for (const name of names) {
        const hit = await stores.get(name)?.match(request);
        if (hit) return hit;
      }
      return undefined;
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const fetchImpl = async (request: unknown, init?: { method?: string; body?: string }) => {
    const url = new URL(typeof request === "string" ? request : (request as { url: string }).url, `https://${hostname}`).href;
    network.requests.push(url);
    if (!network.online) throw new TypeError("Failed to fetch");
    if (init?.method === "POST") {
      network.posts.push({ url, body: init.body ?? "" });
      return basic(new Response("{}", { status: 200 }));
    }
    if (url.endsWith("/api/push/config")) return basic(Response.json({ publicKey: network.pushKey }));
    if (network.redirects.has(url)) return Response.redirect(`${ORIGIN}/fr/auth/signup`, 307);
    return url.includes("/_next/static/") ? basic(new Response("js", { status: 200 })) : html(network.pages.get(url) ?? url);
  };
  const self = {
    location: { hostname, origin: `https://${hostname}` },
    addEventListener: (type: string, handler: Handler) => {
      handlers[type] = handler;
    },
    skipWaiting: () => undefined,
    clients: {
      claim: async () => undefined,
      matchAll: async () => windows,
      openWindow: async (url: string) => {
        opened.push(url);
        return null;
      },
    },
    registration: {
      showNotification: async (title: string, options: { data?: { url?: string } }) => {
        shown.push({ title, options });
      },
      pushManager: {
        async subscribe(options: { applicationServerKey: unknown }) {
          subscribed.push(options);
          return { toJSON: () => ({ endpoint: "https://push.example/new", keys: { p256dh: "p", auth: "a" } }) };
        },
      },
    },
  };
  const source = readFileSync(path.resolve(__dirname, "../../../../public/sw.js"), "utf8");
  new Function("self", "caches", "fetch", source)(self, caches, fetchImpl);

  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const dispatch = async (url: string, mode = "cors") => {
    let responded: Promise<Response> | null = null;
    const waits: Array<Promise<unknown>> = [];
    handlers.fetch({
      request: { method: "GET", mode, url },
      respondWith(promise: Promise<Response>) {
        responded = promise;
      },
      waitUntil(promise: Promise<unknown>) {
        waits.push(promise.catch(() => undefined));
      },
    });
    if (!responded) return null;
    const response = await (responded as Promise<Response>);
    await Promise.all(waits);
    await settle();
    return response;
  };
  /** Any other event (install, message, pushsubscriptionchange…); resolves once the work it started is done. */
  const fire = async (type: string, event: Record<string, unknown> = {}) => {
    const waits: Array<Promise<unknown>> = [];
    handlers[type]({
      ...event,
      waitUntil(promise: Promise<unknown>) {
        waits.push(promise.catch(() => undefined));
      },
    });
    await Promise.all(waits);
    await settle();
  };
  /** A message from a page (postMessage to the worker). */
  const message = (data: unknown) => fire("message", { data });
  const install = () => fire("install");
  /** A tap on a notification carrying `data`. */
  const clickNotification = (data: unknown) => fire("notificationclick", { notification: { data, close: () => undefined } });
  /** A Web Push message whose JSON payload is `payload`. */
  const push = (payload: unknown) => fire("push", { data: { json: () => payload, text: () => JSON.stringify(payload) } });
  return { network, dispatch, message, install, fire, store, subscribed, windows, opened, clickNotification, push, shown };
}

interface FakeWindow {
  url: string;
  focus: ReturnType<typeof vi.fn>;
  navigate: ReturnType<typeof vi.fn>;
  postMessage: ReturnType<typeof vi.fn>;
}

const fakeWindow = (url: string): FakeWindow => {
  const client: FakeWindow = {
    url,
    focus: vi.fn(async () => client),
    navigate: vi.fn(async (next: string) => {
      client.url = next;
      return client;
    }),
    postMessage: vi.fn(),
  };
  return client;
};

/** Addresses that look like a path of the site but resolve to another one (a backslash is read as "/"), or are no page. */
const FOREIGN_URLS = [
  "/\\evil.example",
  "\\\\evil.example/fr",
  "/\\/evil.example",
  "//evil.example/fr",
  "https://evil.example/fr/coach/alerts",
  "javascript:alert(1)",
  42,
  null,
];

describe("service worker: static cache keeps the files still in use (LRU)", () => {
  it("never evicts a file used at every load, however many newer builds were cached", async () => {
    const sw = loadServiceWorker();
    const load = (file: string) => sw.dispatch(`${ORIGIN}/_next/static/chunks/${file}`);
    await load("framework-0f1e2d.js");
    for (let i = 0; i < 300; i++) {
      await load(`page-${i}.js`);
      if (i % 50 === 0) await load("framework-0f1e2d.js");
    }
    await load("framework-0f1e2d.js");
    const cache = sw.store("sahafit-static-v1");
    expect(cache.entries.size).toBe(300);
    // The oldest unused files of old builds went first
    expect(cache.entries.has(`${ORIGIN}/_next/static/chunks/page-0.js`)).toBe(false);
    sw.network.online = false;
    await expect(load("framework-0f1e2d.js")).resolves.toBeInstanceOf(Response);
  });

  it("moves a hit to the end of the cache, at most once per interval (each move rewrites the file)", async () => {
    const sw = loadServiceWorker();
    const load = (file: string) => sw.dispatch(`${ORIGIN}/_next/static/chunks/${file}`);
    await load("a.js");
    await load("b.js");
    const cache = sw.store("sahafit-static-v1");
    await load("a.js");
    expect([...cache.entries.keys()].map((url) => url.split("/").pop())).toEqual(["b.js", "a.js"]);
    const puts = cache.puts;
    await load("a.js");
    await load("a.js");
    expect(cache.puts).toBe(puts);
    // The hit itself is served from the cache
    expect(sw.network.requests.filter((url) => url.endsWith("/a.js"))).toHaveLength(1);
  });
});

describe("service worker: running pages offline", () => {
  const visitOnline = async (sw: ReturnType<typeof loadServiceWorker>, pathname: string) => {
    await sw.dispatch(`${ORIGIN}${pathname}`, "navigate");
  };

  it("serves the cached /{locale}/running shell for the summary URL /{locale}/running?run=<id>&new=1 (query ignored)", async () => {
    const sw = loadServiceWorker();
    await visitOnline(sw, "/fr/running");
    sw.network.online = false;
    const response = await sw.dispatch(`${ORIGIN}/fr/running?run=${RUN_ID}&new=1`, "navigate");
    expect(await response?.text()).toBe(`<html>${ORIGIN}/fr/running</html>`);
  });

  it("answers an uncached run detail with a tiny page moving to the cached shell, never with another route's HTML", async () => {
    const sw = loadServiceWorker();
    await visitOnline(sw, "/fr/running");
    sw.network.online = false;
    const response = await sw.dispatch(`${ORIGIN}/fr/running/${RUN_ID.toUpperCase()}?new=1`, "navigate");
    expect(response?.status).toBe(200);
    expect(response?.headers.get("content-type")).toContain("text/html");
    expect(response?.headers.get("cache-control")).toBe("no-store");
    const body = (await response?.text()) ?? "";
    expect(body).toContain(`location.replace("/fr/running?run=${RUN_ID}&new=1")`);
    // Self-contained: no external file, and not the cached shell itself
    expect(body).not.toMatch(/\s(?:src|href)=/);
    expect(body).not.toContain(`${ORIGIN}/fr/running`);
    // Never stored as the page of that run
    expect(sw.store("sahafit-pages-v1").entries.has(`${ORIGIN}/fr/running/${RUN_ID.toUpperCase()}`)).toBe(false);

    const withoutNew = await sw.dispatch(`${ORIGIN}/fr/running/${RUN_ID}`, "navigate");
    expect(await withoutNew?.text()).toContain(`location.replace("/fr/running?run=${RUN_ID}")`);
  });

  it("keeps the locale-less routes and serves a cached detail page as it is", async () => {
    const sw = loadServiceWorker();
    await visitOnline(sw, "/running");
    await visitOnline(sw, `/en/running/${RUN_ID}`);
    sw.network.online = false;
    expect(await (await sw.dispatch(`${ORIGIN}/running/${RUN_ID}`, "navigate"))?.text()).toContain(`location.replace("/running?run=${RUN_ID}")`);
    expect(await (await sw.dispatch(`${ORIGIN}/en/running/${RUN_ID}`, "navigate"))?.text()).toBe(`<html>${ORIGIN}/en/running/${RUN_ID}</html>`);
  });

  it("fails as before when the shell is not cached either, or for another running route", async () => {
    const sw = loadServiceWorker();
    await visitOnline(sw, "/fr/running");
    sw.network.online = false;
    await expect(sw.dispatch(`${ORIGIN}/es/running/${RUN_ID}`, "navigate")).rejects.toThrow("Failed to fetch");
    await expect(sw.dispatch(`${ORIGIN}/fr/running/history`, "navigate")).rejects.toThrow("Failed to fetch");
    await expect(sw.dispatch(`${ORIGIN}/fr/running/not-a-run-id`, "navigate")).rejects.toThrow("Failed to fetch");
  });

  it("uses the network first when it answers", async () => {
    const sw = loadServiceWorker();
    await visitOnline(sw, "/fr/running");
    const response = await sw.dispatch(`${ORIGIN}/fr/running/${RUN_ID}?new=1`, "navigate");
    expect(await response?.text()).toBe(`<html>${ORIGIN}/fr/running/${RUN_ID}?new=1</html>`);
  });
});

describe("service worker: HIIT pages offline", () => {
  const SESSION_ID = `hiit-${RUN_ID}`;

  it("keeps the /{locale}/hiit shell and serves it for a session summary offline (query ignored)", async () => {
    const sw = loadServiceWorker();
    await sw.dispatch(`${ORIGIN}/fr/hiit`, "navigate");
    sw.network.online = false;
    const summary = await sw.dispatch(`${ORIGIN}/fr/hiit?session=${SESSION_ID}&new=1`, "navigate");
    expect(await summary?.text()).toBe(`<html>${ORIGIN}/fr/hiit</html>`);
    const repeat = await sw.dispatch(`${ORIGIN}/fr/hiit?repeat=${SESSION_ID}`, "navigate");
    expect(await repeat?.text()).toBe(`<html>${ORIGIN}/fr/hiit</html>`);
  });

  it("uses the network first, and fails as before when nothing is cached", async () => {
    const sw = loadServiceWorker();
    await sw.dispatch(`${ORIGIN}/en/hiit`, "navigate");
    const online = await sw.dispatch(`${ORIGIN}/en/hiit?session=${SESSION_ID}`, "navigate");
    expect(await online?.text()).toBe(`<html>${ORIGIN}/en/hiit?session=${SESSION_ID}</html>`);
    // Not a HIIT page: pass-through, never cached
    await sw.dispatch(`${ORIGIN}/fr/hiitclub`, "navigate");
    expect([...sw.store("sahafit-pages-v1").entries.keys()]).toEqual([`${ORIGIN}/en/hiit`]);
    sw.network.online = false;
    await expect(sw.dispatch(`${ORIGIN}/ar/hiit`, "navigate")).rejects.toThrow("Failed to fetch");
  });

  it("never replaces a complete shell with a render made without the exercise library (kept when nothing is cached)", async () => {
    const sw = loadServiceWorker();
    const page = `${ORIGIN}/fr/hiit`;
    const pages = sw.store("sahafit-pages-v1").entries;
    sw.network.pages.set(page, "<main data-hiit-media=\"unavailable\">");
    await sw.dispatch(page, "navigate");
    // Nothing better cached: the incomplete render still lets the timer open offline
    expect(await pages.get(page)?.clone().text()).toBe("<html><main data-hiit-media=\"unavailable\"></html>");

    sw.network.pages.set(page, "<main data-hiit-media=\"ok\">");
    await sw.dispatch(page, "navigate");
    expect(await pages.get(page)?.clone().text()).toBe("<html><main data-hiit-media=\"ok\"></html>");

    // The database is down again: neither a navigation nor an in-app request overwrites the complete copy
    sw.network.pages.set(page, "<main data-hiit-media=\"unavailable\">");
    await sw.dispatch(page, "navigate");
    await sw.message({ type: "cache-page", path: "/fr/hiit" });
    expect(await pages.get(page)?.clone().text()).toBe("<html><main data-hiit-media=\"ok\"></html>");
    sw.network.online = false;
    const offline = await sw.dispatch(`${page}?session=${SESSION_ID}`, "navigate");
    expect(await offline?.text()).toBe("<html><main data-hiit-media=\"ok\"></html>");
  });

  it("fetches and keeps the shell when a page reached by an in-app link asks for it", async () => {
    const sw = loadServiceWorker();
    await sw.message({ type: "cache-page", path: "/fr/hiit" });
    expect(sw.network.requests).toEqual([`${ORIGIN}/fr/hiit`]);
    expect(sw.store("sahafit-pages-v1").entries.has(`${ORIGIN}/fr/hiit`)).toBe(true);
    sw.network.online = false;
    const response = await sw.dispatch(`${ORIGIN}/fr/hiit?session=${SESSION_ID}&new=1`, "navigate");
    expect(await response?.text()).toBe(`<html>${ORIGIN}/fr/hiit</html>`);
  });

  it("only fetches same-origin HIIT paths on request, never a URL chosen freely by a page", async () => {
    const sw = loadServiceWorker();
    for (const data of [
      { type: "cache-page", path: "/fr/tools" },
      { type: "cache-page", path: "/fr/running" },
      { type: "cache-page", path: "//evil.example/fr/hiit" },
      { type: "cache-page", path: "https://evil.example/fr/hiit" },
      { type: "cache-page", path: `/fr/hiit/${"a".repeat(300)}` },
      { type: "cache-page", path: 42 },
      { type: "other", path: "/fr/hiit" },
      null,
      "cache-page",
    ]) {
      await sw.message(data);
    }
    expect(sw.network.requests).toEqual([]);
    expect(sw.store("sahafit-pages-v1").entries.size).toBe(0);
  });

  it("never caches on a development host", async () => {
    const sw = loadServiceWorker({ hostname: "localhost" });
    await sw.message({ type: "cache-page", path: "/fr/hiit" });
    expect(sw.network.requests).toEqual([]);
  });
});

describe("service worker: offline page and untouched requests", () => {
  it("answers a page that needs the network with the offline page kept at install", async () => {
    const sw = loadServiceWorker();
    await sw.install();
    const online = await sw.dispatch(`${ORIGIN}/fr/programs`, "navigate");
    expect(await online?.text()).toBe(`<html>${ORIGIN}/fr/programs</html>`);
    sw.network.online = false;
    const offline = await sw.dispatch(`${ORIGIN}/ar/programs?id=3`, "navigate");
    expect(await offline?.text()).toBe("kept:/offline.html");
    // Never stored as the page of that address
    expect(sw.store("sahafit-pages-v1").entries.size).toBe(0);
  });

  it("answers the timer or the run screen never kept here with the offline page too", async () => {
    const sw = loadServiceWorker();
    await sw.install();
    sw.network.online = false;
    expect(await (await sw.dispatch(`${ORIGIN}/fr/hiit`, "navigate"))?.text()).toBe("kept:/offline.html");
    expect(await (await sw.dispatch(`${ORIGIN}/fr/running/${RUN_ID}`, "navigate"))?.text()).toBe("kept:/offline.html");
  });

  it("leaves images, data requests and development hosts to the browser", async () => {
    const sw = loadServiceWorker();
    await sw.install();
    expect(await sw.dispatch(`${ORIGIN}/images/home/hero.jpg`)).toBeNull();
    expect(await sw.dispatch(`${ORIGIN}/fr/programs?_rsc=1x2y`)).toBeNull();
    expect(await sw.dispatch(`${ORIGIN}/api/push/config`, "navigate")).toBeNull();
    expect(await sw.dispatch("https://tile.openstreetmap.org/1/1/1.png")).toBeNull();
    const dev = loadServiceWorker({ hostname: "localhost" });
    expect(await dev.dispatch("https://localhost/fr/programs", "navigate")).toBeNull();
    expect(await dev.dispatch("https://localhost/_next/static/chunks/a.js")).toBeNull();
  });

  it("serves the offline page's images from the network, and from the install cache without one", async () => {
    const sw = loadServiceWorker();
    const icon = `${ORIGIN}/android-chrome-192x192.png`;
    await sw.install();
    expect(await (await sw.dispatch(icon))?.text()).toBe(`<html>${icon}</html>`);
    sw.network.online = false;
    expect(await (await sw.dispatch(icon))?.text()).toBe("kept:/android-chrome-192x192.png");
  });
});

describe("service worker: the timer prepared offline before its first visit", () => {
  const PAGE = `${ORIGIN}/fr/hiit`;
  const SHELL =
    "<script src=\"/_next/static/chunks/main-app.js\" async></script><link rel=\"stylesheet\" href=\"/_next/static/css/app.css?dpl=dpl_7\">" +
    "<script>self.__next_f.push([1,\"3:I[4,[\\\"/_next/static/chunks/hiit-page.js\\\",\\\"/_next/static/chunks/main-app.js\\\"],\\\"default\\\"]\"])</script>" +
    "<a href=\"/_next/static/chunks/data.json\">x</a><link rel=\"preload\" href=\"/_next/static/media/inter.woff2\" as=\"font\">";

  it("keeps the page and every build file it names, so it opens offline without having been displayed", async () => {
    const sw = loadServiceWorker();
    sw.network.pages.set(PAGE, SHELL);
    await sw.message({ type: "prepare-offline", path: "/fr/hiit" });
    const files = [...sw.store("sahafit-static-v1").entries.keys()].map((url) => url.replace(`${ORIGIN}/_next/static/`, ""));
    expect(files).toEqual(["chunks/main-app.js", "css/app.css?dpl=dpl_7", "chunks/hiit-page.js", "media/inter.woff2"]);
    sw.network.online = false;
    expect(await (await sw.dispatch(`${PAGE}?session=x`, "navigate"))?.text()).toBe(`<html>${SHELL}</html>`);
    expect(await (await sw.dispatch(`${ORIGIN}/_next/static/chunks/hiit-page.js`))?.text()).toBe("js");
  });

  it("fetches nothing while the kept copy is recent, and refreshes it after 12 hours", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-29T08:00:00Z"));
    const sw = loadServiceWorker();
    sw.network.pages.set(PAGE, SHELL);
    await sw.dispatch(PAGE, "navigate");
    sw.network.requests.length = 0;
    await sw.message({ type: "prepare-offline", path: "/fr/hiit" });
    expect(sw.network.requests).toEqual([]);
    vi.setSystemTime(new Date("2026-09-29T20:30:00Z"));
    await sw.message({ type: "prepare-offline", path: "/fr/hiit" });
    expect(sw.network.requests[0]).toBe(PAGE);
    // Files already kept are not downloaded again
    await sw.message({ type: "cache-page", path: "/fr/hiit" });
    expect(sw.network.requests.filter((url) => url.endsWith("/main-app.js"))).toHaveLength(1);
  });

  it("never keeps a redirect (visitor, expired session) as the timer", async () => {
    const sw = loadServiceWorker();
    sw.network.redirects.add(PAGE);
    await sw.message({ type: "prepare-offline", path: "/fr/hiit" });
    await sw.message({ type: "cache-page", path: "/fr/hiit" });
    expect(sw.store("sahafit-pages-v1").entries.size).toBe(0);
  });

  it("only prepares the pages a page may ask for", async () => {
    const sw = loadServiceWorker();
    await sw.message({ type: "prepare-offline", path: "/fr/profile" });
    await sw.message({ type: "prepare-offline", path: "https://evil.example/fr/hiit" });
    expect(sw.network.requests).toEqual([]);
  });
});

describe("service worker: notifications", () => {
  it("renews a dropped subscription with the same key and sends it to the server", async () => {
    const sw = loadServiceWorker();
    const key = new Uint8Array([4, 1, 2]).buffer;
    await sw.fire("pushsubscriptionchange", { oldSubscription: { options: { applicationServerKey: key } } });
    expect(sw.subscribed).toEqual([{ userVisibleOnly: true, applicationServerKey: key }]);
    expect(sw.network.posts).toEqual([
      { url: `${ORIGIN}/api/push/subscribe`, body: JSON.stringify({ endpoint: "https://push.example/new", keys: { p256dh: "p", auth: "a" } }) },
    ]);
  });

  it("reads the site's key when the old subscription does not give it, and does nothing without one", async () => {
    const sw = loadServiceWorker();
    await sw.fire("pushsubscriptionchange", {});
    expect(Array.from(sw.subscribed[0].applicationServerKey as Uint8Array)).toEqual([4, 0, 16]);
    expect(sw.network.posts).toHaveLength(1);

    const unconfigured = loadServiceWorker();
    unconfigured.network.pushKey = null;
    await unconfigured.fire("pushsubscriptionchange", {});
    expect(unconfigured.subscribed).toEqual([]);
    expect(unconfigured.network.posts).toEqual([]);
  });

  it("brings back the page of an interrupted run without reloading it (focusOnly), and opens it when none is left", async () => {
    const sw = loadServiceWorker();
    const other = fakeWindow(`${ORIGIN}/fr/hiit`);
    const running = fakeWindow(`${ORIGIN}/fr/running`);
    sw.windows.push(other, running);
    await sw.clickNotification({ url: "/fr/running", focusOnly: true });
    expect(running.focus).toHaveBeenCalledTimes(1);
    expect(running.navigate).not.toHaveBeenCalled();
    expect(other.focus).not.toHaveBeenCalled();

    // The run was left on another page of the site (mini bar): that window is focused as it is
    sw.windows.splice(1, 1);
    await sw.clickNotification({ url: "/fr/running", focusOnly: true });
    expect(other.focus).toHaveBeenCalledTimes(1);
    expect(other.navigate).not.toHaveBeenCalled();

    sw.windows.splice(0);
    await sw.clickNotification({ url: "/fr/running", focusOnly: true });
    expect(sw.opened).toEqual([`${ORIGIN}/fr/running`]);
  });

  it("asks an open window to go to the page of a push notification itself: focused, never navigated (a run may live in it)", async () => {
    const sw = loadServiceWorker();
    const open = fakeWindow(`${ORIGIN}/fr/running`);
    sw.windows.push(open);
    await sw.clickNotification({ url: "/fr/coach/alerts?student=7#latest" });
    expect(open.navigate).not.toHaveBeenCalled();
    expect(open.focus).toHaveBeenCalledTimes(1);
    expect(open.postMessage).toHaveBeenCalledWith({ type: NOTIFICATION_NAVIGATE_MESSAGE, path: "/fr/coach/alerts?student=7#latest" });
    // In front first, then asked
    expect(open.focus.mock.invocationCallOrder[0]).toBeLessThan(open.postMessage.mock.invocationCallOrder[0]);
    expect(sw.opened).toEqual([]);

    // A window already on that page is the one asked
    const alerts = fakeWindow(`${ORIGIN}/fr/coach/alerts`);
    sw.windows.push(alerts);
    await sw.clickNotification({ url: "/fr/coach/alerts" });
    expect(alerts.postMessage).toHaveBeenCalledWith({ type: NOTIFICATION_NAVIGATE_MESSAGE, path: "/fr/coach/alerts" });
    expect(open.postMessage).toHaveBeenCalledTimes(1);

    // A notification without a language finds the window that shows its page with one (proxy.ts adds it)
    const elsewhere = fakeWindow(`${ORIGIN}/fr/programs/generate`);
    const coachAlerts = fakeWindow(`${ORIGIN}/fr/coach/alerts`);
    sw.windows.splice(0, 2, elsewhere, coachAlerts);
    await sw.clickNotification({ url: "/coach/alerts" });
    expect(coachAlerts.postMessage).toHaveBeenCalledWith({ type: NOTIFICATION_NAVIGATE_MESSAGE, path: "/coach/alerts" });
    expect(elsewhere.postMessage).not.toHaveBeenCalled();

    // A window that refuses the focus is still asked
    const refusing = fakeWindow(`${ORIGIN}/fr`);
    refusing.focus.mockRejectedValueOnce(new Error("InvalidAccessError"));
    sw.windows.splice(0, 2, refusing);
    await sw.clickNotification({ url: "/fr/profile" });
    expect(refusing.postMessage).toHaveBeenCalledWith({ type: NOTIFICATION_NAVIGATE_MESSAGE, path: "/fr/profile" });

    // No window of the site left (another site's window does not count): a new one is opened on the page
    sw.windows.splice(0, 1, fakeWindow("https://other.example/fr/profile"));
    await sw.clickNotification({ url: "/fr/coach/alerts" });
    expect(sw.opened).toEqual([`${ORIGIN}/fr/coach/alerts`]);
  });

  it("never opens nor asks for another site, backslashes included: the site's root instead", async () => {
    const sw = loadServiceWorker();
    for (const url of FOREIGN_URLS) await sw.clickNotification({ url });
    expect(sw.opened).toEqual(FOREIGN_URLS.map(() => `${ORIGIN}/`));

    const open = fakeWindow(`${ORIGIN}/fr`);
    sw.windows.push(open);
    for (const url of FOREIGN_URLS) await sw.clickNotification({ url, focusOnly: true });
    for (const url of FOREIGN_URLS) await sw.clickNotification({ url });
    expect(open.navigate).not.toHaveBeenCalled();
    expect(open.postMessage.mock.calls.map(([message]) => message.path)).toEqual(FOREIGN_URLS.map(() => "/"));
    // A full address of the site itself is a page of the site
    await sw.clickNotification({ url: `${ORIGIN}/fr/coach/alerts` });
    expect(open.postMessage).toHaveBeenLastCalledWith({ type: NOTIFICATION_NAVIGATE_MESSAGE, path: "/fr/coach/alerts" });
  });

  it("shows a push with a page of the site only, resolved like the browser resolves it", async () => {
    const sw = loadServiceWorker();
    await sw.push({ title: "Alerte", body: "Un élève a besoin de toi", url: "/fr/coach/alerts?student=7", tag: "alert-7" });
    expect(sw.shown[0]).toMatchObject({ title: "Alerte", options: { tag: "alert-7", renotify: true, data: { url: "/fr/coach/alerts?student=7" } } });
    for (const url of FOREIGN_URLS) await sw.push({ title: "Alerte", url });
    expect(sw.shown.slice(1).map(({ options }) => options.data?.url)).toEqual(FOREIGN_URLS.map(() => "/"));
  });
});

describe("the worker's languages", () => {
  it("are the site's, so a notification without a language finds its page", () => {
    const source = readFileSync(path.resolve(__dirname, "../../../../public/sw.js"), "utf8");
    const list = /const LOCALES = (\[[^\]]*\]);/.exec(source)?.[1];
    expect(list && (JSON.parse(list) as string[]).sort()).toEqual([...locales].sort());
  });
});
