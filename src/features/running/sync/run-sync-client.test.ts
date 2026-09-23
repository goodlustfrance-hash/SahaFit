import { gunzipSync } from "node:zlib";

import { describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";

import { createRunRepository, outboxId } from "../storage/run-repository";
import { makeFixTuple, makeHeader, makePayload, T0, testUuid } from "./test-fixtures";
import { backoffDelay, createRunSync, SYNC_MAX_INVALID_ATTEMPTS } from "./run-sync-client";

import type { RunSessionHeader } from "../model/types";
import type { RunSyncRequest, RunSyncResult } from "./run-sync.schema";

// The engine is not needed here (buildPayload is injected); keep its module out of these tests
vi.mock("../model/track-engine", () => ({ replay: vi.fn() }));

const USER = "user-a";

type Handler = (request: RunSyncRequest) => Response | Promise<Response>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** The server answer when everything is accepted. */
const acceptAll: Handler = (request) =>
  json({
    results: [
      ...request.sessions.map((session): RunSyncResult => ({ id: session.id, kind: "session", status: "ok", revision: session.revision })),
      ...request.deletions.map((deletion): RunSyncResult => ({ id: deletion.id, kind: "deletion", status: "ok", revision: deletion.revision })),
    ],
  });

function setup(options: { handler?: Handler; fixesPerRun?: number } = {}) {
  const repository = createRunRepository(new IDBFactory());
  const clock = { now: T0 + 3_600_000 };
  const user: { id: string | null } = { id: USER };
  let handler: Handler = options.handler ?? acceptAll;
  const requests: Array<{ body: RunSyncRequest; gzip: boolean }> = [];
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    const gzip = headers["Content-Encoding"] === "gzip";
    const text = gzip ? gunzipSync(Buffer.from(init.body as ArrayBuffer)).toString("utf8") : (init.body as string);
    const body = JSON.parse(text) as RunSyncRequest;
    requests.push({ body, gzip });
    return handler(body);
  });
  const fixes = Array.from({ length: options.fixesPerRun ?? 3 }, (_, index) => makeFixTuple(index + 10));
  const sync = createRunSync({
    repository,
    fetch: fetchMock as unknown as typeof fetch,
    now: () => clock.now,
    currentUserId: () => user.id,
    random: () => 0.5,
    buildPayload: (header) => makePayload({ id: header.id, revision: header.revision, title: header.title, fixes }),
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
