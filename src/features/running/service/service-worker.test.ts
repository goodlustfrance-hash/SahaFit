import path from "path";
import { readFileSync } from "fs";

import { describe, expect, it } from "vitest";

/** public/sw.js run against in-memory caches and a fake network (node environment). */

type Handler = (event: unknown) => void;

/** Cache API order: put() removes the previous entry for the key and appends the new one; keys() is in that order. */
class FakeCache {
  entries = new Map<string, Response>();
  puts = 0;
  async match(request: Request | string) {
    return this.entries.get(typeof request === "string" ? request : request.url)?.clone();
  }
  async put(request: Request | string, response: Response) {
    const key = typeof request === "string" ? request : request.url;
    this.puts++;
    this.entries.delete(key);
    this.entries.set(key, response);
  }
  async keys() {
    return [...this.entries.keys()].map((url) => new Request(url));
  }
  async delete(request: Request | string) {
    return this.entries.delete(typeof request === "string" ? request : request.url);
  }
  async addAll() {}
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

const ORIGIN = "https://saha-fit.com";
const RUN_ID = "3f2b8c1e-8a4e-4c1b-9b7e-0d6a3c2f1e5a";

function loadServiceWorker({ hostname = "saha-fit.com" }: { hostname?: string } = {}) {
  /** `pages`: HTML body answered for a URL (default: the URL itself). */
  const network = { online: true, requests: [] as string[], pages: new Map<string, string>() };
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
  const fetchImpl = async (request: unknown) => {
    const url = typeof request === "string" ? request : (request as { url: string }).url;
    network.requests.push(url);
    if (!network.online) throw new TypeError("Failed to fetch");
    return url.includes("/_next/static/") ? basic(new Response("js", { status: 200 })) : html(network.pages.get(url) ?? url);
  };
  const self = {
    location: { hostname, origin: `https://${hostname}` },
    addEventListener: (type: string, handler: Handler) => {
      handlers[type] = handler;
    },
    skipWaiting: () => undefined,
    clients: { claim: async () => undefined },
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
  /** A message from a page (postMessage to the worker); resolves once the work it started is done. */
  const message = async (data: unknown) => {
    const waits: Array<Promise<unknown>> = [];
    handlers.message({
      data,
      waitUntil(promise: Promise<unknown>) {
        waits.push(promise.catch(() => undefined));
      },
    });
    await Promise.all(waits);
    await settle();
  };
  return { network, dispatch, message, store };
}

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
