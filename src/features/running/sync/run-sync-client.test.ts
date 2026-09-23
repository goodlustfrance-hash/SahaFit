import { gunzipSync } from "node:zlib";

import { afterEach, describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";

import { createRunRepository, outboxId } from "../storage/run-repository";
import { makeFixTuple, makeHeader, makePayload, T0, testUuid } from "./test-fixtures";
import { backoffDelay, createRunSync, isParked, SYNC_MAX_INVALID_ATTEMPTS, SYNC_REQUEST_TIMEOUT_MS } from "./run-sync-client";

import type { RunRepository } from "../storage/run-repository";
import type { RunSessionHeader } from "../model/types";
import type { RunSyncRequest, RunSyncResult } from "./run-sync.schema";

// The engine is not needed here (buildPayload is injected); keep its module out of these tests
vi.mock("../model/track-engine", () => ({ replay: vi.fn() }));

const USER = "user-a";

type Handler = (request: RunSyncRequest, init: RequestInit) => Response | Promise<Response>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** The server answer when everything is accepted. */
const acceptAll = (request: RunSyncRequest): Response =>
  json({
    results: [
      ...request.sessions.map((session): RunSyncResult => ({ id: session.id, kind: "session", status: "ok", revision: session.revision })),
      ...request.deletions.map((deletion): RunSyncResult => ({ id: deletion.id, kind: "deletion", status: "ok", revision: deletion.revision })),
    ],
  });

interface SetupOptions {
  handler?: Handler;
  fixesPerRun?: number;
  /** Wraps the IndexedDB repository used by the sync client (to interleave another tab's writes). */
  wrap?: (repository: RunRepository) => RunRepository;
  /** Called while the payload of a run is built (inside the round). */
  onBuild?: (header: RunSessionHeader) => void;
}

function setup(options: SetupOptions = {}) {
  const repository = createRunRepository(new IDBFactory());
  const clock = { now: T0 + 3_600_000 };
  const user: { id: string | null } = { id: USER };
  let handler: Handler = options.handler ?? acceptAll;
  const requests: Array<{ body: RunSyncRequest; gzip: boolean; owner: string | undefined; cookieUser: string | null }> = [];
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    const gzip = headers["Content-Encoding"] === "gzip";
    const text = gzip ? gunzipSync(Buffer.from(init.body as ArrayBuffer)).toString("utf8") : (init.body as string);
    const body = JSON.parse(text) as RunSyncRequest;
    // The cookies a browser would send: those of whoever is signed in when the request leaves
    requests.push({ body, gzip, owner: headers["X-Run-Owner"], cookieUser: user.id });
    return handler(body, init);
  });
  const fixes = Array.from({ length: options.fixesPerRun ?? 3 }, (_, index) => makeFixTuple(index + 10));
  const sync = createRunSync({
    repository: options.wrap ? options.wrap(repository) : repository,
    fetch: fetchMock as unknown as typeof fetch,
    now: () => clock.now,
    currentUserId: () => user.id,
    random: () => 0.5,
    buildPayload: (header) => {
      options.onBuild?.(header);
      return makePayload({ id: header.id, revision: header.revision, title: header.title, fixes });
    },
  });
  const addRun = async (overrides: Partial<RunSessionHeader> = {}) => {
    const header = makeHeader({ syncState: "local", ...overrides });
    await repository.createSession(header);
    return header;
  };
  return {
    repository,
    sync,
    clock,
    user,
    requests,
    fetchMock,
    addRun,
    setHandler(next: Handler) {
      handler = next;
    },
  };
}

describe("backoffDelay", () => {
  it("follows 5 s, 15 s, 1 min, 5 min, 15 min then 30 min, with ±20 % jitter", () => {
    const middle = () => 0.5;
    expect([1, 2, 3, 4, 5, 6, 7, 20].map((attempts) => backoffDelay(attempts, middle))).toEqual([
      5_000, 15_000, 60_000, 300_000, 900_000, 1_800_000, 1_800_000, 1_800_000,
    ]);
    expect(backoffDelay(1, () => 0)).toBe(4_000);
    expect(backoffDelay(1, () => 0.999_999)).toBe(6_000);
  });
});

describe("createRunSync", () => {
  it("uploads a finished run and marks it synced", async () => {
    const env = setup();
    await env.addRun({ revision: 2 });
    await env.sync.queueUpsert(testUuid(1));
    expect((await env.repository.getSession(testUuid(1)))?.syncState).toBe("pending");
    expect(env.sync.nextAttemptAt()).toBe(env.clock.now);

    const result = await env.sync.syncNow();
    expect(result).toEqual({ sent: 1, failed: 0, authRequired: false });
    expect(env.requests).toHaveLength(1);
    expect(env.requests[0].body.sessions.map((session) => [session.id, session.revision])).toEqual([[testUuid(1), 2]]);
    const header = await env.repository.getSession(testUuid(1));
    expect(header).toMatchObject({ syncedRevision: 2, syncState: "synced", syncError: null });
    expect(await env.repository.listOutbox()).toEqual([]);
    expect(env.sync.nextAttemptAt()).toBeNull();
  });

  it("runs one round at a time and queues one op per run", async () => {
    const env = setup();
    await env.addRun();
    await env.sync.queueUpsert(testUuid(1));
    await env.sync.queueUpsert(testUuid(1));
    expect(await env.repository.listOutbox()).toHaveLength(1);

    const [first, second] = [env.sync.syncNow(), env.sync.syncNow()];
    expect(second).toBe(first);
    await first;
    expect(env.fetchMock).toHaveBeenCalledTimes(1);
    expect(env.requests[0].body.sessions).toHaveLength(1);

    // Nothing left: a new round sends nothing
    await env.sync.syncNow();
    expect(env.fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the op and stops on 401", async () => {
    const env = setup({ handler: () => json({ error: "UNAUTHORIZED" }, 401) });
    await env.addRun();
    await env.sync.queueUpsert(testUuid(1));

    const result = await env.sync.syncNow();
    expect(result).toEqual({ sent: 0, failed: 0, authRequired: true });
    expect(await env.repository.getSession(testUuid(1))).toMatchObject({ syncState: "auth_required", syncedRevision: 0 });
    const [op] = await env.repository.listOutbox();
    expect(op).toMatchObject({ attempts: 0, nextAttemptAt: env.clock.now });
  });

  it("retries with backoff when offline, then succeeds", async () => {
    const env = setup({ handler: () => Promise.reject(new TypeError("Failed to fetch")) });
    await env.addRun();
    await env.sync.queueUpsert(testUuid(1));

    expect(await env.sync.syncNow()).toEqual({ sent: 0, failed: 1, authRequired: false });
    let [op] = await env.repository.listOutbox();
    expect(op).toMatchObject({ attempts: 1, lastError: "network", nextAttemptAt: env.clock.now + 5_000 });
    expect(env.sync.nextAttemptAt()).toBe(env.clock.now + 5_000);

    // Not due yet: nothing is sent
    await env.sync.syncNow();
    expect(env.fetchMock).toHaveBeenCalledTimes(1);

    env.clock.now += 5_000;
    await env.sync.syncNow();
    [op] = await env.repository.listOutbox();
    expect(op).toMatchObject({ attempts: 2, nextAttemptAt: env.clock.now + 15_000 });

    env.setHandler(acceptAll);
    env.clock.now += 15_000;
    expect(await env.sync.syncNow()).toEqual({ sent: 1, failed: 0, authRequired: false });
    expect(await env.repository.listOutbox()).toEqual([]);
    expect((await env.repository.getSession(testUuid(1)))?.syncState).toBe("synced");
  });

  it("backs off on server errors", async () => {
    const env = setup({ handler: () => json({ error: "INTERNAL_SERVER_ERROR" }, 500) });
    await env.addRun();
    await env.sync.queueUpsert(testUuid(1));
    expect(await env.sync.syncNow()).toEqual({ sent: 0, failed: 1, authRequired: false });
    const [op] = await env.repository.listOutbox();
    expect(op).toMatchObject({ attempts: 1, lastError: "server_error", nextAttemptAt: env.clock.now + 5_000 });
  });

  it("purges the local copy when the server says the run was deleted", async () => {
    const env = setup({
      handler: (request) => json({ results: request.sessions.map((session) => ({ id: session.id, kind: "session", status: "deleted", revision: 9 })) }),
    });
    await env.addRun();
    await env.repository.appendRecords(testUuid(1), [{ kind: "event", seq: 0, type: "start", at: T0 }]);
    await env.sync.queueUpsert(testUuid(1));

    expect(await env.sync.syncNow()).toEqual({ sent: 1, failed: 0, authRequired: false });
    expect(await env.repository.getSession(testUuid(1))).toBeNull();
    expect(await env.repository.getRecords(testUuid(1))).toEqual([]);
    expect(await env.repository.listOutbox()).toEqual([]);
  });

  it("shows an error and waits 30 min on not_found", async () => {
    const env = setup({
      handler: (request) => json({ results: request.sessions.map((session) => ({ id: session.id, kind: "session", status: "not_found", revision: null })) }),
    });
    await env.addRun();
    await env.sync.queueUpsert(testUuid(1));
    expect(await env.sync.syncNow()).toEqual({ sent: 0, failed: 1, authRequired: false });
    expect(await env.repository.getSession(testUuid(1))).toMatchObject({ syncState: "error", syncError: "not_found" });
    const [op] = await env.repository.listOutbox();
    expect(op).toMatchObject({ attempts: 1, lastError: "not_found", nextAttemptAt: env.clock.now + 1_800_000 });
  });

  it("stops retrying an invalid run after 5 attempts, until a new revision is queued", async () => {
    const env = setup({
      handler: (request) => json({ results: request.sessions.map((session) => ({ id: session.id, kind: "session", status: "invalid", revision: 1 })) }),
    });
    await env.addRun();
    await env.sync.queueUpsert(testUuid(1));
    for (let attempt = 0; attempt < SYNC_MAX_INVALID_ATTEMPTS + 2; attempt++) {
      await env.sync.syncNow();
      env.clock.now += 1_800_000 * 2;
    }
    expect(env.fetchMock).toHaveBeenCalledTimes(SYNC_MAX_INVALID_ATTEMPTS);
    expect(env.sync.nextAttemptAt()).toBeNull();
    expect((await env.repository.listOutbox())[0]).toMatchObject({ attempts: SYNC_MAX_INVALID_ATTEMPTS, lastError: "invalid" });

    // The user edits the run: a new revision is a new chance
    env.setHandler(acceptAll);
    await env.repository.updateSession(testUuid(1), { revision: 2, title: "Corrigé" });
    await env.sync.queueUpsert(testUuid(1));
    expect(await env.sync.syncNow()).toEqual({ sent: 1, failed: 0, authRequired: false });
    expect(env.requests.at(-1)?.body.sessions[0]).toMatchObject({ revision: 2, title: "Corrigé" });
  });

  it("never sends the runs of another account, nor guest runs", async () => {
    const env = setup();
    await env.addRun({ id: testUuid(1), ownerId: USER });
    await env.addRun({ id: testUuid(2), ownerId: "user-b" });
    await env.addRun({ id: testUuid(3), ownerId: null });
    for (const n of [1, 2, 3]) await env.sync.queueUpsert(testUuid(n));
    expect((await env.repository.listOutbox()).map((op) => op.sessionId).sort()).toEqual([testUuid(1), testUuid(2)]);

    await env.sync.syncNow();
    expect(env.requests.flatMap((request) => request.body.sessions.map((session) => session.id))).toEqual([testUuid(1)]);
    expect((await env.repository.listOutbox()).map((op) => op.sessionId)).toEqual([testUuid(2)]);

    // Signed out: nothing at all is sent
    env.user.id = null;
    expect(await env.sync.syncNow()).toEqual({ sent: 0, failed: 0, authRequired: false });
    expect(env.fetchMock).toHaveBeenCalledTimes(1);

    // user-b signs in on this device: only now is their run sent
    env.user.id = "user-b";
    await env.sync.syncNow();
    expect(env.requests.at(-1)?.body.sessions.map((session) => session.id)).toEqual([testUuid(2)]);
  });

  it("deletes the local run at once and sends the deletion", async () => {
    const env = setup();
    await env.addRun({ revision: 4 });
    await env.repository.appendRecords(testUuid(1), [{ kind: "event", seq: 0, type: "start", at: T0 }]);
    await env.sync.queueUpsert(testUuid(1));
    await env.sync.queueDelete(testUuid(1));

    expect(await env.repository.getSession(testUuid(1))).toBeNull();
    expect(await env.repository.getRecords(testUuid(1))).toEqual([]);
    expect((await env.repository.listOutbox()).map((op) => [op.id, op.revision])).toEqual([[outboxId("delete", testUuid(1)), 5]]);

    expect(await env.sync.syncNow()).toEqual({ sent: 1, failed: 0, authRequired: false });
    expect(env.requests[0].body).toEqual({ sessions: [], deletions: [{ id: testUuid(1), revision: 5 }] });
    expect(await env.repository.listOutbox()).toEqual([]);
  });

  it("deletes a guest run locally without any server operation", async () => {
    const env = setup();
    await env.addRun({ ownerId: null });
    await env.sync.queueDelete(testUuid(1));
    expect(await env.repository.getSession(testUuid(1))).toBeNull();
    expect(await env.repository.listOutbox()).toEqual([]);
  });

  it("keeps the op when a newer revision is queued during the request", async () => {
    const env = setup();
    await env.addRun({ revision: 1 });
    await env.sync.queueUpsert(testUuid(1));
    env.setHandler(async (request) => {
      // The user renames the run while the upload is in flight
      await env.repository.updateSession(testUuid(1), { revision: 2, title: "Nouveau titre" });
      await env.sync.queueUpsert(testUuid(1));
      return acceptAll(request);
    });

    await env.sync.syncNow();
    expect(await env.repository.getSession(testUuid(1))).toMatchObject({ syncedRevision: 1, syncState: "pending" });
    expect((await env.repository.listOutbox()).map((op) => op.revision)).toEqual([2]);

    env.setHandler(acceptAll);
    await env.sync.syncNow();
    expect(await env.repository.getSession(testUuid(1))).toMatchObject({ syncedRevision: 2, syncState: "synced" });
    expect(await env.repository.listOutbox()).toEqual([]);
  });

  it("does not queue nor upload a run that is still being recorded", async () => {
    const env = setup();
    await env.addRun({ status: "recording" });
    await env.sync.queueUpsert(testUuid(1));
    expect(await env.repository.listOutbox()).toEqual([]);

    // An op enqueued directly for an unfinished run is kept, never sent
    await env.repository.enqueue({
      id: outboxId("upsert", testUuid(1)),
      kind: "upsert",
      sessionId: testUuid(1),
      ownerId: USER,
      revision: 1,
      attempts: 0,
      nextAttemptAt: T0,
      lastError: null,
      createdAt: T0,
    });
    await env.sync.syncNow();
    expect(env.fetchMock).not.toHaveBeenCalled();
    expect(await env.repository.listOutbox()).toHaveLength(1);
  });

  it("groups at most 3 runs per request", async () => {
    const env = setup();
    for (const n of [1, 2, 3, 4]) {
      await env.addRun({ id: testUuid(n), createdAt: T0 + n });
      await env.sync.queueUpsert(testUuid(n));
    }
    expect(await env.sync.syncNow()).toEqual({ sent: 4, failed: 0, authRequired: false });
    expect(env.requests.map((request) => request.body.sessions.length)).toEqual([3, 1]);
  });

  it("sends a run of more than 1 MB of JSON on its own", async () => {
    const env = setup({ fixesPerRun: 12_000 });
    await env.addRun({ id: testUuid(1) });
    await env.addRun({ id: testUuid(2) });
    await env.sync.queueUpsert(testUuid(1));
    await env.sync.queueUpsert(testUuid(2));
    expect(await env.sync.syncNow()).toEqual({ sent: 2, failed: 0, authRequired: false });
    expect(env.requests.map((request) => request.body.sessions.length)).toEqual([1, 1]);
  });

  it("gzips large uploads", async () => {
    const env = setup({ fixesPerRun: 2_000 });
    await env.addRun();
    await env.sync.queueUpsert(testUuid(1));
    expect(await env.sync.syncNow()).toEqual({ sent: 1, failed: 0, authRequired: false });
    expect(env.requests[0].gzip).toBe(true);
    expect(env.requests[0].body.sessions[0].fixes).toHaveLength(2_000);
  });

  it("does not send a payload that fails local validation", async () => {
    const env = setup();
    await env.addRun({ title: "x".repeat(500) });
    await env.sync.queueUpsert(testUuid(1));
    expect(await env.sync.syncNow()).toEqual({ sent: 0, failed: 1, authRequired: false });
    expect(env.fetchMock).not.toHaveBeenCalled();
    expect(await env.repository.getSession(testUuid(1))).toMatchObject({ syncState: "error", syncError: "invalid" });
  });

  it("reschedules an op the server did not answer", async () => {
    const env = setup({ handler: () => json({ results: [] }) });
    await env.addRun();
    await env.sync.queueUpsert(testUuid(1));
    expect(await env.sync.syncNow()).toEqual({ sent: 0, failed: 1, authRequired: false });
    expect((await env.repository.listOutbox())[0]).toMatchObject({ attempts: 1, lastError: "missing_result" });
  });
});

/** Lets fake-indexeddb (setImmediate) and promise chains progress. */
const flush = async (rounds = 20) => {
  for (let index = 0; index < rounds; index++) await new Promise((resolve) => setImmediate(resolve));
};

describe("createRunSync: signed-in account", () => {
  it("names the account it sends as in every request", async () => {
    const env = setup();
    env.user.id = "user a/é";
    await env.addRun({ ownerId: "user a/é" });
    await env.sync.queueUpsert(testUuid(1));
    await env.sync.syncNow();
    expect(env.requests.map((request) => request.owner)).toEqual([encodeURIComponent("user a/é")]);
  });

  it("stops the round when another account signs in during it, and never sends a run under that account", async () => {
    const env = setup({
      handler: (request) => {
        // Account A signs out and B signs in while the first request is in flight (a long round after a time offline)
        env.user.id = "user-b";
        return acceptAll(request);
      },
    });
    for (const n of [1, 2, 3, 4]) {
      await env.addRun({ id: testUuid(n), createdAt: T0 + n });
      await env.sync.queueUpsert(testUuid(n));
    }

    expect(await env.sync.syncNow()).toEqual({ sent: 3, failed: 0, authRequired: false });
    // One request, sent while A was signed in; the 4th run of A was neither built nor sent
    expect(env.requests.map((request) => [request.cookieUser, request.body.sessions.length])).toEqual([[USER, 3]]);
    const [left] = await env.repository.listOutbox();
    expect(left).toMatchObject({ sessionId: testUuid(4), ownerId: USER, revision: 1, attempts: 0, lastError: null });
    expect(await env.repository.getSession(testUuid(4))).toMatchObject({ syncState: "pending", syncedRevision: 0 });

    // The rounds of B never touch it; it leaves with the next round of A
    await env.sync.syncNow();
    expect(env.fetchMock).toHaveBeenCalledTimes(1);
    env.user.id = USER;
    env.setHandler(acceptAll);
    await env.sync.syncNow();
    expect(env.requests.map((request) => [request.cookieUser, request.body.sessions.map((session) => session.id)])).toEqual([
      [USER, [testUuid(1), testUuid(2), testUuid(3)]],
      [USER, [testUuid(4)]],
    ]);
  });

  it("sends nothing when the account changes while the last run is being built", async () => {
    const env = setup({
      onBuild: () => {
        env.user.id = "user-b";
      },
    });
    await env.addRun();
    await env.sync.queueUpsert(testUuid(1));
    expect(await env.sync.syncNow()).toEqual({ sent: 0, failed: 0, authRequired: false });
    expect(env.fetchMock).not.toHaveBeenCalled();
    expect((await env.repository.listOutbox())[0]).toMatchObject({ attempts: 0, lastError: null });
  });

  it("keeps the ops like a 401 when the server says its session is another account (409)", async () => {
    const env = setup({ handler: () => json({ error: "ACCOUNT_MISMATCH" }, 409) });
    await env.addRun();
    await env.sync.queueUpsert(testUuid(1));
    expect(await env.sync.syncNow()).toEqual({ sent: 0, failed: 0, authRequired: true });
    expect(await env.repository.getSession(testUuid(1))).toMatchObject({ syncState: "auth_required", syncError: "account_mismatch" });
    expect((await env.repository.listOutbox())[0]).toMatchObject({ attempts: 0, nextAttemptAt: env.clock.now });
    expect(env.sync.nextAttemptAt()).toBeNull();
  });
});

describe("createRunSync: after a 401", () => {
  /** What the service does: a round each time nextAttemptAt() is reached. */
  const runScheduler = async (env: ReturnType<typeof setup>, steps: number) => {
    for (let step = 0; step < steps; step++) {
      const due = env.sync.nextAttemptAt();
      if (due === null || due > env.clock.now) return;
      await env.sync.syncNow();
      env.clock.now += 1_000;
    }
  };

  it("reports nothing due until the account changes, so that a timer does not send a 401 every second", async () => {
    const env = setup({ handler: () => json({ error: "UNAUTHORIZED" }, 401) });
    await env.addRun();
    await env.sync.queueUpsert(testUuid(1));
    expect((await env.sync.syncNow()).authRequired).toBe(true);
    expect(env.sync.nextAttemptAt()).toBeNull();
    await runScheduler(env, 10);
    expect(env.fetchMock).toHaveBeenCalledTimes(1);
    // The op itself is kept as it was
    expect((await env.repository.listOutbox())[0]).toMatchObject({ attempts: 0, lastError: null });

    // Signed out, then another account: the block was for user-a only
    env.user.id = null;
    expect(env.sync.nextAttemptAt()).not.toBeNull();
    env.user.id = "user-b";
    await env.addRun({ id: testUuid(2), ownerId: "user-b" });
    await env.sync.queueUpsert(testUuid(2));
    expect(env.sync.nextAttemptAt()).toBe(env.clock.now);
  });

  it("reports the ops as due again after resumeAfterSignIn() or once a request is accepted", async () => {
    const env = setup({ handler: () => json({ error: "UNAUTHORIZED" }, 401) });
    await env.addRun();
    await env.sync.queueUpsert(testUuid(1));
    await env.sync.syncNow();
    expect(env.sync.nextAttemptAt()).toBeNull();
    env.sync.resumeAfterSignIn();
    expect(env.sync.nextAttemptAt()).toBe(env.clock.now);

    // 401 again, then the same account signs in again (the client may never have seen it signed out)
    await env.sync.syncNow();
    expect(env.sync.nextAttemptAt()).toBeNull();
    env.setHandler(acceptAll);
    await env.addRun({ id: testUuid(2), createdAt: T0 + 10 });
    await env.sync.queueUpsert(testUuid(2));
    expect(await env.sync.syncNow()).toEqual({ sent: 2, failed: 0, authRequired: false });
    await env.addRun({ id: testUuid(3), createdAt: T0 + 20 });
    await env.sync.queueUpsert(testUuid(3));
    expect(env.sync.nextAttemptAt()).toBe(env.clock.now);
  });
});

describe("createRunSync: a request that never answers", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** A stalled connection: never answers, but honours an AbortSignal like a real fetch. */
  const stalled: Handler = (_request, init) =>
    new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new DOMException("The operation was aborted", "AbortError")));
    });

  async function stallThenRecover(handler: Handler) {
    // Only the timers are fake: fake-indexeddb runs on setImmediate
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const env = setup({ handler });
    await env.addRun();
    await env.sync.queueUpsert(testUuid(1));

    let settled = false;
    const first = env.sync.syncNow();
    void first.then(() => (settled = true));
    while (env.fetchMock.mock.calls.length === 0) await flush(1);
    await vi.advanceTimersByTimeAsync(SYNC_REQUEST_TIMEOUT_MS - 1);
    await flush();
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    // The stalled request counts as a network failure: the op is rescheduled and the round ends
    expect(await first).toEqual({ sent: 0, failed: 1, authRequired: false });
    expect((await env.repository.listOutbox())[0]).toMatchObject({ attempts: 1, lastError: "network", nextAttemptAt: env.clock.now + 5_000 });

    // The network is back: a later round is a new one and sends the run again
    env.setHandler(acceptAll);
    env.clock.now += 5_000;
    const second = env.sync.syncNow();
    expect(second).not.toBe(first);
    expect(await second).toEqual({ sent: 1, failed: 0, authRequired: false });
    expect(await env.repository.getSession(testUuid(1))).toMatchObject({ syncState: "synced" });
    expect(env.fetchMock).toHaveBeenCalledTimes(2);
  }

  it("aborts the request after the timeout and lets the next round send the run", async () => {
    let aborted = false;
    await stallThenRecover((request, init) => {
      init.signal?.addEventListener("abort", () => (aborted = true));
      return stalled(request, init);
    });
    expect(aborted).toBe(true);
  });

  it("does not wait forever for a fetch that ignores the abort signal", async () => {
    await stallThenRecover(() => new Promise<Response>(() => undefined));
  });

  it("does not wait forever for an answer body that stops arriving", async () => {
    await stallThenRecover(() => new Response(new ReadableStream({ start: () => undefined }), { status: 200 }));
  });
});

describe("createRunSync: another tab queues a revision while the previous one is completed", () => {
  const ID = testUuid(1);
  const OP = outboxId("upsert", ID);

  /**
   * The edit of another tab (new revision + queueUpsert) runs right before the removeOutbox / updateOutbox of the
   * op that was sent: the latest point where it can happen. Arguments are passed through unchanged.
   */
  function racing(hookOn: "removeOutbox" | "updateOutbox", status: RunSyncResult["status"], edit: (repository: RunRepository) => Promise<void>) {
    let armed = false;
    const env = setup({
      handler: (request) => json({ results: request.sessions.map((session) => ({ id: session.id, kind: "session", status, revision: session.revision })) }),
      wrap: (inner) => ({
        ...inner,
        async removeOutbox(...args) {
          if (armed && hookOn === "removeOutbox" && args[0] === OP) {
            armed = false;
            await edit(inner);
          }
          return inner.removeOutbox(...args);
        },
        async updateOutbox(...args) {
          if (armed && hookOn === "updateOutbox" && args[0] === OP && args[1].attempts !== undefined) {
            armed = false;
            await edit(inner);
          }
          return inner.updateOutbox(...args);
        },
      }),
    });
    const otherTab = createRunSync({
      repository: env.repository,
      fetch: env.fetchMock as unknown as typeof fetch,
      now: () => env.clock.now,
      currentUserId: () => USER,
    });
    return {
      env,
      otherTab,
      arm() {
        armed = true;
      },
    };
  }

  it("keeps the newer revision queued when the older one is acknowledged, and sends it next", async () => {
    const setupResult = racing("removeOutbox", "ok", async (repository) => {
      await repository.updateSession(ID, { title: "Titre corrigé", revision: 2 });
      await setupResult.otherTab.queueUpsert(ID);
    });
    const { env, arm } = setupResult;
    await env.addRun({ revision: 1 });
    await env.sync.queueUpsert(ID);
    arm();

    await env.sync.syncNow();
    expect(await env.repository.getSession(ID)).toMatchObject({ revision: 2, syncedRevision: 1, syncState: "pending" });
    expect((await env.repository.listOutbox()).map((op) => [op.id, op.revision, op.attempts])).toEqual([[OP, 2, 0]]);

    env.setHandler(acceptAll);
    await env.sync.syncNow();
    expect(env.requests.map((request) => request.body.sessions.map((session) => session.revision))).toEqual([[1], [2]]);
    expect(await env.repository.getSession(ID)).toMatchObject({ syncedRevision: 2, syncState: "synced" });
  });

  it("never parks the newer revision with the failures of the older one", async () => {
    const setupResult = racing("updateOutbox", "invalid", async (repository) => {
      await repository.updateSession(ID, { title: "Fractionné au stade", revision: 2 });
      await setupResult.otherTab.queueUpsert(ID);
    });
    const { env, arm } = setupResult;
    await env.addRun({ revision: 1 });
    await env.sync.queueUpsert(ID);
    await env.repository.updateOutbox(OP, { attempts: SYNC_MAX_INVALID_ATTEMPTS - 1, lastError: "invalid" });
    arm();

    await env.sync.syncNow();
    const [op] = await env.repository.listOutbox();
    expect(op).toMatchObject({ revision: 2, attempts: 0, lastError: null });
    expect(isParked(op)).toBe(false);
  });

  it("does not move a newer op back to the revision it is building", async () => {
    const other: { tab: ReturnType<typeof createRunSync> | null } = { tab: null };
    let armed = true;
    const env = setup({
      wrap: (inner) => ({
        ...inner,
        async updateOutbox(...args) {
          // Another tab saves revision 3 and queues it after revision 2 was built, before the op is moved to 2
          if (armed && args[1].revision !== undefined) {
            armed = false;
            await inner.updateSession(ID, { revision: 3, title: "Encore" });
            await other.tab?.queueUpsert(ID);
          }
          return inner.updateOutbox(...args);
        },
      }),
    });
    other.tab = createRunSync({
      repository: env.repository,
      fetch: env.fetchMock as unknown as typeof fetch,
      now: () => env.clock.now,
      currentUserId: () => USER,
    });
    // The op still holds revision 1 while the run is at revision 2 (its queueUpsert has not run yet)
    await env.addRun({ revision: 2 });
    await env.repository.enqueue({ id: OP, kind: "upsert", sessionId: ID, ownerId: USER, revision: 1, attempts: 3, nextAttemptAt: T0, lastError: "network", createdAt: T0 });

    await env.sync.syncNow();
    expect(armed).toBe(false);
    expect(env.requests[0].body.sessions.map((session) => session.revision)).toEqual([2]);
    expect((await env.repository.listOutbox()).map((op) => [op.revision, op.attempts, op.lastError])).toEqual([[3, 0, null]]);
    expect(await env.repository.getSession(ID)).toMatchObject({ syncedRevision: 2, syncState: "pending" });
    await env.sync.syncNow();
    expect(env.requests.map((request) => request.body.sessions.map((session) => session.revision))).toEqual([[2], [3]]);
  });

  it("resets the failures when it moves an op to the newer revision it sends", async () => {
    const env = setup({ handler: () => json({ error: "INTERNAL_SERVER_ERROR" }, 500) });
    await env.addRun({ revision: 2 });
    await env.repository.enqueue({ id: OP, kind: "upsert", sessionId: ID, ownerId: USER, revision: 1, attempts: 4, nextAttemptAt: T0, lastError: "invalid", createdAt: T0 });
    await env.sync.syncNow();
    expect((await env.repository.listOutbox())[0]).toMatchObject({ revision: 2, attempts: 1, lastError: "server_error" });
  });

  it("keeps the newer revision with natural IndexedDB scheduling and three open tabs", async () => {
    // S uploads revision 1; E saves a new title (revision 2) and queues it as the answer arrives; X queues another
    // run at the same moment. The writes of X delay those of E, so that the op of E lands between the read and the
    // write of a non-atomic check.
    const factory = new IDBFactory();
    const [repoS, repoE, repoX] = [createRunRepository(factory), createRunRepository(factory), createRunRepository(factory)];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const sent: number[] = [];
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string) as RunSyncRequest;
      sent.push(...body.sessions.map((session) => session.revision));
      await gate;
      return acceptAll(body);
    });
    const deps = {
      fetch: fetchMock as unknown as typeof fetch,
      now: () => T0 + 3_600_000,
      currentUserId: () => USER,
      random: () => 0.5,
      compress: false,
    };
    const buildPayload = (header: RunSessionHeader) => makePayload({ id: header.id, revision: header.revision });
    const syncS = createRunSync({ ...deps, repository: repoS, buildPayload });
    const syncE = createRunSync({ ...deps, repository: repoE, buildPayload });
    await repoS.createSession(makeHeader({ id: ID, revision: 1, syncedRevision: 0 }));
    await syncS.queueUpsert(ID);

    const round = syncS.syncNow();
    while (fetchMock.mock.calls.length === 0) await flush(1);
    await repoE.updateSession(ID, { title: "Fractionné au stade", revision: 2 });
    release();
    const edit = syncE.queueUpsert(ID);
    const otherRun = { id: "", kind: "upsert" as const, sessionId: testUuid(2), ownerId: USER, attempts: 0, nextAttemptAt: 0, lastError: null };
    const other = Promise.all([1, 2].map((revision) => repoX.enqueue({ ...otherRun, revision, createdAt: 0 })));
    await Promise.all([round, edit, other]);

    expect((await repoS.listOutbox()).filter((op) => op.id === OP).map((op) => op.revision)).toEqual([2]);
    await syncS.syncNow();
    expect(sent).toEqual([1, 2]);
    expect(await repoS.getSession(ID)).toMatchObject({ syncedRevision: 2, syncState: "synced" });
  });
});
