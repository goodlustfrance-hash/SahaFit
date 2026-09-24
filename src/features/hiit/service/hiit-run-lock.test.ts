import { afterEach, describe, expect, it, vi } from "vitest";

import { flushMicrotasks } from "./test-utils/fakes";
import { createWebHiitRunLocks } from "./hiit-run-lock";

interface LockRequest {
  name: string;
  options: { ifAvailable: boolean };
  /** The request's promise settled: the browser no longer holds the lock for this page. */
  settled: boolean;
}

/**
 * navigator.locks as the browser runs it for an `ifAvailable` request: the callback is called later with the lock (or
 * null when another page holds the name), and the lock is held until the callback's promise settles.
 */
function createFakeNavigatorLocks(options: { available?: boolean; held?: Array<{ name?: string }> } = {}) {
  const requests: LockRequest[] = [];
  const locks = {
    request(name: string, requestOptions: { ifAvailable: boolean }, callback: (lock: unknown) => Promise<void>) {
      const request: LockRequest = { name, options: requestOptions, settled: false };
      requests.push(request);
      return Promise.resolve()
        .then(() => callback(options.available === false ? null : { name, mode: "exclusive" }))
        .finally(() => {
          request.settled = true;
        });
    },
    query: async () => ({ held: options.held ?? [] }),
  };
  return { locks, requests };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createWebHiitRunLocks", () => {
  it("grants a no-op lock without navigator.locks", async () => {
    vi.stubGlobal("navigator", {});
    const locks = createWebHiitRunLocks();
    const lock = await locks.acquire("hiit-a-1");
    expect(lock).not.toBeNull();
    expect(() => lock?.release()).not.toThrow();
    // Always granted, even twice: no cross-tab protection in such a browser
    expect(await locks.acquire("hiit-a-1")).not.toBeNull();
    expect(await locks.held()).toEqual(new Set());
    vi.stubGlobal("navigator", { locks: { request: "not a function" } });
    expect(await locks.acquire("hiit-a-1")).not.toBeNull();
    // Server render: no navigator at all
    vi.stubGlobal("navigator", undefined);
    expect(await createWebHiitRunLocks().acquire("hiit-a-1")).not.toBeNull();
  });

  it("returns null when the name is held", async () => {
    const { locks, requests } = createFakeNavigatorLocks({ available: false });
    vi.stubGlobal("navigator", { locks });
    expect(await createWebHiitRunLocks().acquire("hiit-a-1")).toBeNull();
    // Asked without waiting, under the HIIT name of the session
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ name: "sahafit-hiit:hiit-a-1", options: { ifAvailable: true } });
  });

  it("holds the lock until release()", async () => {
    const { locks, requests } = createFakeNavigatorLocks();
    vi.stubGlobal("navigator", { locks });
    const pending = createWebHiitRunLocks().acquire("hiit-a-1");
    // The request reaches the browser inside the call: a tab reading the session later can never get the lock first
    expect(requests).toHaveLength(1);
    const lock = await pending;
    expect(lock).not.toBeNull();
    await flushMicrotasks();
    expect(requests[0].settled).toBe(false);
    lock?.release();
    await flushMicrotasks();
    expect(requests[0].settled).toBe(true);
  });

  it("returns a no-op lock when request throws or rejects", async () => {
    vi.stubGlobal("navigator", {
      locks: {
        request: () => {
          throw new Error("SecurityError");
        },
      },
    });
    const thrown = await createWebHiitRunLocks().acquire("hiit-a-1");
    expect(thrown).not.toBeNull();
    expect(() => thrown?.release()).not.toThrow();
    vi.stubGlobal("navigator", { locks: { request: () => Promise.reject(new Error("AbortError")) } });
    const rejected = await createWebHiitRunLocks().acquire("hiit-a-1");
    expect(rejected).not.toBeNull();
    expect(() => rejected?.release()).not.toThrow();
  });

  it("held() lists only HIIT ids", async () => {
    const { locks } = createFakeNavigatorLocks({
      held: [{ name: "sahafit-hiit:hiit-a-1" }, { name: "sahafit-run:run-1" }, {}, { name: "sahafit-hiit:hiit-b-2" }],
    });
    vi.stubGlobal("navigator", { locks });
    expect(await createWebHiitRunLocks().held()).toEqual(new Set(["hiit-a-1", "hiit-b-2"]));
    // Unknown (empty) without query(), or when it fails
    vi.stubGlobal("navigator", { locks: { request: locks.request } });
    expect(await createWebHiitRunLocks().held()).toEqual(new Set());
    vi.stubGlobal("navigator", { locks: { ...locks, query: () => Promise.reject(new Error("SecurityError")) } });
    expect(await createWebHiitRunLocks().held()).toEqual(new Set());
  });
});
