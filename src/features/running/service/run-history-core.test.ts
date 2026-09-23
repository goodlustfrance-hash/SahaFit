import { afterEach, describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";

import { RUN_SYNC_OWNER_HEADER, runSyncEnvelopeSchema } from "../sync/run-sync.schema";
import { createRunSync } from "../sync/run-sync-client";
import { buildSyncPayload } from "../sync/build-sync-payload";
import { createRunRepository, outboxId } from "../storage/run-repository";
import { createFakeRunDb } from "../server/test-run-db";
import { applySyncRequest, deleteAllRunSessions, getRunSessionDetail, listRunSessions } from "../server/run-sessions.server";
import { RUN_ALGORITHM_VERSION } from "../model/types";
import { replay } from "../model/track-engine";
import { createRunLog, samplePath, T0 as TRACK_T0, testRunConfig, toFixes } from "../model/test-utils/synthetic-track";
import { personalRecords } from "../model/records";
import { createRunner, createTrackerEnv, runConfig, USER } from "./test-utils/fake-services";
import {
  attachGuestRuns,
  buildRunDetail,
  combineRunHistory,
  deleteAllRuns,
  deleteRun,
  exportAllRuns,
  loadLocalRunHistory,
  loadRunDetail,
  loadRunHistory,
  loadRunRecords,
  manualDistanceProblem,
  matchesFilters,
  mergeHistory,
  mergePersonalRecords,
  recordsFromServerDetail,
  refreshRunFromServer,
  RunHistoryError,
  serverToHistoryItem,
  setManualDistance,
  updateRunMeta,
} from "./run-history-core";

import type { RunSessionDetail, RunSessionListItem } from "../server/run-sessions.server";
import type { RunConfig, RunRecord, RunSessionHeader } from "../model/types";
import type { TrackerEnv } from "./test-utils/fake-services";
import type { RunHistoryDeps, RunHistoryItem } from "./run-history-core";

const envs: TrackerEnv[] = [];

afterEach(() => {
  for (const env of envs.splice(0)) env.tracker.dispose();
});

/** Records a real run with the tracker (fake GPS) and returns its id. */
async function recordRun(env: TrackerEnv, options: { ownerId?: string | null; config?: RunConfig; seconds?: number } = {}) {
  await env.tracker.prepare(options.config ?? runConfig(), options.ownerId === undefined ? USER : options.ownerId);
  await env.tracker.start();
  const id = env.tracker.getSnapshot().sessionId as string;
  if ((options.config?.mode ?? "free") !== "treadmill") await createRunner(env.clock, env.location).move(options.seconds ?? 20, 3);
  else await env.clock.advance((options.seconds ?? 20) * 1_000);
  await env.tracker.finish();
  return id;
}

function newEnv() {
  const env = createTrackerEnv();
  envs.push(env);
  return env;
}

type FetchHandler = (url: string, init?: RequestInit) => Response | Promise<Response>;

function historyDeps(env: TrackerEnv, handler: FetchHandler = () => Promise.reject(new TypeError("offline"))) {
  const sync = {
    queueUpsert: vi.fn(async (_id: string) => undefined),
    queueDelete: vi.fn(async (id: string) => env.repository.deleteSession(id)),
  };
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => handler(String(input), init));
  const requestSync = vi.fn();
  const deps: RunHistoryDeps = {
    repository: env.repository,
    sync,
    fetch: fetchMock as unknown as typeof fetch,
    now: () => env.clock.now(),
    requestSync,
  };
  return { deps, sync, fetchMock, requestSync };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const item = (overrides: Partial<RunHistoryItem>): RunHistoryItem => ({
  id: "a",
  startedAt: 1_000,
  mode: "free",
  distanceM: 1_000,
  distanceSource: "gps",
  activeMs: 300_000,
  observedMs: 300_000,
  activeKcal: null,
  calorieStatus: "unavailable",
  steps: null,
  title: null,
  syncState: "synced",
  origin: "local",
  summary: null,
  status: "finished",
  revision: 1,
  endedAt: null,
  elapsedMs: 300_000,
  avgPaceSecPerKm: 300,
  feeling: null,
  ...overrides,
});

/** The server copy of a run, as GET /api/running/sessions/[id] returns it (built from the real upload payload). */
async function serverDetailOf(env: TrackerEnv, id: string): Promise<RunSessionDetail> {
  const header = await env.repository.getSession(id);
  const payload = buildSyncPayload(header!, await env.repository.getRecords(id));
  return {
    id: payload.id,
    revision: payload.revision,
    mode: payload.mode,
    status: payload.status,
    title: payload.title,
    note: payload.note,
    feeling: payload.feeling,
    startedAt: payload.summary.startedAt ?? 0,
    endedAt: payload.summary.endedAt,
    config: payload.config as unknown as RunSessionDetail["config"],
    summary: payload.summary as unknown as RunSessionDetail["summary"],
    manualDistanceM: payload.manualDistanceM,
    algorithmVersion: payload.algorithmVersion,
    clientCreatedAt: payload.clientCreatedAt,
    clientUpdatedAt: payload.clientUpdatedAt,
    createdAt: payload.clientUpdatedAt,
    updatedAt: payload.clientUpdatedAt,
    events: payload.events,
    fixes: payload.fixes,
    steps: payload.steps,
  };
}

describe("history list", () => {
  it("merges by id: the local copy wins unless the server has a newer revision", () => {
    const merged = mergeHistory(
      [item({ id: "a", revision: 2, title: "local a" }), item({ id: "b", revision: 1, title: "local b", startedAt: 3_000 })],
      [
        item({ id: "a", revision: 2, origin: "server", title: "server a" }),
        item({ id: "b", revision: 3, origin: "server", title: "server b", startedAt: 3_000 }),
        item({ id: "c", origin: "server", startedAt: 2_000 }),
      ],
    );
    expect(merged.map((run) => [run.id, run.title ?? null, run.origin])).toEqual([
      ["b", "server b", "server"],
      ["c", null, "server"],
      ["a", "local a", "local"],
    ]);
  });

  it("filters by start time (from inclusive, to exclusive) and mode", () => {
    expect(matchesFilters({ startedAt: 1_000, mode: "free" }, { from: 1_000, to: 2_000 })).toBe(true);
    expect(matchesFilters({ startedAt: 2_000, mode: "free" }, { from: 1_000, to: 2_000 })).toBe(false);
    expect(matchesFilters({ startedAt: 1_500, mode: "free" }, { mode: "treadmill" })).toBe(false);
    expect(matchesFilters({ startedAt: 1_500, mode: "free" }, { mode: "all" })).toBe(true);
  });

  it("never turns unreadable server values into numbers", () => {
    const row = {
      id: "x",
      revision: 2,
      mode: "free",
      status: "finished",
      title: null,
      feeling: null,
      startedAt: 5_000,
      endedAt: null,
      elapsedMs: 100,
      activeMs: -5,
      observedMs: Number.NaN,
      movingMs: null,
      distanceM: 10,
      distanceSource: "gps",
      avgPaceSecPerKm: 0,
      activeKcal: 12,
      calorieStatus: "unavailable",
      steps: null,
      stepSource: "none",
      algorithmVersion: "run-engine-1",
      clientUpdatedAt: 5_000,
      updatedAt: 5_000,
    } satisfies RunSessionListItem;
    expect(serverToHistoryItem(row)).toMatchObject({
      activeMs: 0,
      observedMs: 0,
      avgPaceSecPerKm: null,
      activeKcal: null,
      syncState: "synced",
    });
    expect(serverToHistoryItem({ ...row, mode: "swimming" })).toBeNull();
  });

  it("shows the local runs when offline, and merges the server copies when online", async () => {
    const env = newEnv();
    const id = await recordRun(env);
    const offline = await loadRunHistory(historyDeps(env).deps, USER, { mode: "all" });
    expect(offline.server).toBe("offline");
    expect(offline.items.map((run) => [run.id, run.origin])).toEqual([[id, "local"]]);
    expect(offline.items[0].summary?.status).toBe("finished");

    const remote = { ...(await serverDetailOf(env, id)), id: crypto.randomUUID() };
    const online = await loadRunHistory(
      historyDeps(env, (url) => {
        expect(url).toBe("/api/running/sessions");
        return json({
          sessions: [
            {
              ...remote,
              elapsedMs: 1,
              activeMs: 1,
              observedMs: 1,
              movingMs: null,
              distanceM: 42,
              distanceSource: "gps",
              avgPaceSecPerKm: null,
              activeKcal: null,
              calorieStatus: "unavailable",
              steps: null,
              stepSource: "none",
            },
          ],
        });
      }).deps,
      USER,
      {},
    );
    expect(online.server).toBe("ok");
    expect(online.items.map((run) => run.origin).sort()).toEqual(["local", "server"]);
  });

  it("lists guest runs when signed out, and counts them for attachment when signed in", async () => {
    const env = newEnv();
    await recordRun(env, { ownerId: null });
    const signedOut = await loadRunHistory(historyDeps(env).deps, null, {});
    expect(signedOut.items).toHaveLength(1);
    expect(signedOut.server).toBe("signed_out");
    const signedIn = await loadRunHistory(historyDeps(env).deps, USER, {});
    expect(signedIn.items).toHaveLength(0);
    expect(signedIn.guestRunCount).toBe(1);
  });
});

describe("run detail", () => {
  it("rebuilds the same run from the local log and from the server copy", async () => {
    const env = newEnv();
    const id = await recordRun(env, { seconds: 40 });
    const { deps } = historyDeps(env);
    const local = await loadRunDetail(deps, id, USER);
    expect(local?.origin).toBe("local");
    expect(local?.fixes).toHaveLength(40);
    expect(local?.segments.size).toBe(local?.track.length);

    const detail = await serverDetailOf(env, id);
    const records = recordsFromServerDetail(detail);
    const fromServer = buildRunDetail(
      {
        id,
        origin: "server",
        ownerId: USER,
        status: "finished",
        config: local!.config,
        title: null,
        note: null,
        feeling: null,
        manualDistanceM: null,
        revision: 1,
        syncState: "synced",
        syncError: null,
      },
      records,
    );
    expect(fromServer.summary).toEqual(local?.summary);
    expect(fromServer.track).toEqual(local?.track);
  });

  it("reads a run that is only on the server, and never shows the local run of another account", async () => {
    const env = newEnv();
    const id = await recordRun(env);
    const detail = await serverDetailOf(env, id);
    await env.repository.deleteSession(id);
    const { deps } = historyDeps(env, (url) => (url.endsWith(id) ? json({ session: detail }) : json({ error: "NOT_FOUND" }, 404)));
    const remote = await loadRunDetail(deps, id, USER);
    expect(remote?.origin).toBe("server");
    expect(remote?.summary.status).toBe("finished");
    expect(await loadRunDetail(deps, crypto.randomUUID(), USER)).toBeNull();

    const other = newEnv();
    const otherId = await recordRun(other, { ownerId: "user-b" });
    expect(await loadRunDetail(historyDeps(other).deps, otherId, null)).toBeNull();
    await expect(loadRunDetail(historyDeps(other).deps, otherId, USER)).rejects.toMatchObject({ code: "offline" });
  });
});

describe("mutations", () => {
  it("edits title, note and feeling with a new revision and queues the upload", async () => {
    const env = newEnv();
    const id = await recordRun(env);
    const { deps, sync, requestSync } = historyDeps(env);
    await updateRunMeta(deps, USER, id, { title: "  Footing  ", note: "", feeling: 4 });
    const header = await env.repository.getSession(id);
    expect(header).toMatchObject({ title: "Footing", note: null, feeling: 4, revision: 2 });
    expect(sync.queueUpsert).toHaveBeenCalledWith(id);
    expect(requestSync).toHaveBeenCalled();
    // Same values again: no new revision
    await updateRunMeta(deps, USER, id, { title: "Footing" });
    expect((await env.repository.getSession(id))?.revision).toBe(2);

    await expect(updateRunMeta(deps, USER, id, { feeling: 6 })).rejects.toBeInstanceOf(RunHistoryError);
    await expect(updateRunMeta(deps, USER, id, { title: "x".repeat(121) })).rejects.toMatchObject({ code: "invalid_input" });
    await expect(updateRunMeta(deps, "user-b", id, { title: "not mine" })).rejects.toMatchObject({ code: "not_found" });
  });

  it("copies a server-only run to the device before editing it", async () => {
    const env = newEnv();
    const id = await recordRun(env);
    const detail = { ...(await serverDetailOf(env, id)), revision: 3 };
    await env.repository.deleteSession(id);
    const { deps, sync } = historyDeps(env, () => json({ session: detail }));
    await updateRunMeta(deps, USER, id, { note: "Vent de face" });
    const header = await env.repository.getSession(id);
    expect(header).toMatchObject({ ownerId: USER, status: "finished", note: "Vent de face", revision: 4, syncedRevision: 3 });
    const records = await env.repository.getRecords(id);
    expect(records).toHaveLength(detail.events.length + detail.fixes.length + detail.steps.length);
    expect(buildSyncPayload(header!, records).revision).toBe(4);
    expect(sync.queueUpsert).toHaveBeenCalledWith(id);
  });

  it("sets a manual distance on a treadmill run only, and recomputes the summary from the log", async () => {
    const env = newEnv();
    const id = await recordRun(env, { config: runConfig({ mode: "treadmill" }), seconds: 600 });
    const { deps } = historyDeps(env);
    await setManualDistance(deps, USER, id, 1_500);
    const header = await env.repository.getSession(id);
    expect(header).toMatchObject({ manualDistanceM: 1_500, revision: 2 });
    expect(header?.summary).toMatchObject({ distanceM: 1_500, distanceSource: "manual" });
    expect(header?.summary?.avgPaceSecPerKm).toBeCloseTo(400, 6);
    await expect(setManualDistance(deps, USER, id, -3)).rejects.toMatchObject({ code: "invalid_input" });
    await expect(setManualDistance(deps, USER, id, Number.NaN)).rejects.toMatchObject({ code: "invalid_input" });

    const gps = await recordRun(env);
    await expect(setManualDistance(deps, USER, gps, 1_000)).rejects.toMatchObject({ code: "not_treadmill" });
  });

  it("deletes a local run through the sync client, and a server-only run through a deletion op", async () => {
    const env = newEnv();
    const id = await recordRun(env);
    const { deps, sync, requestSync } = historyDeps(env);
    await deleteRun(deps, USER, id);
    expect(sync.queueDelete).toHaveBeenCalledWith(id);
    expect(await env.repository.getSession(id)).toBeNull();

    const remoteId = crypto.randomUUID();
    await deleteRun(deps, USER, remoteId, 4);
    const [op] = await env.repository.listOutbox();
    expect(op).toMatchObject({ id: outboxId("delete", remoteId), kind: "delete", ownerId: USER, revision: 5 });
    expect(requestSync).toHaveBeenCalled();
    await expect(deleteRun(deps, null, crypto.randomUUID())).rejects.toMatchObject({ code: "not_found" });
  });

  it("attaches the finished guest runs to the account", async () => {
    const env = newEnv();
    const id = await recordRun(env, { ownerId: null });
    const { deps, sync } = historyDeps(env);
    expect(await attachGuestRuns(deps, USER)).toBe(1);
    expect((await env.repository.getSession(id))?.ownerId).toBe(USER);
    expect(sync.queueUpsert).toHaveBeenCalledWith(id);
    expect(await attachGuestRuns(deps, USER)).toBe(0);
  });
});

describe("personal records", () => {
  it("merges the records of each run exactly like personalRecords over all runs", async () => {
    const env = newEnv();
    await recordRun(env, { seconds: 400 });
    await recordRun(env, { seconds: 200 });
    const result = await loadRunRecords({ repository: env.repository }, USER);
    expect(result.usedRunCount).toBe(2);
    const headers = await env.repository.listSessions(USER);
    const runs = await Promise.all(
      headers.map(async (header) => {
        const rebuilt = replay(await env.repository.getRecords(header.id), header.config);
        return { id: header.id, summary: rebuilt.summary, track: rebuilt.track, gaps: rebuilt.summary.gaps, verified: true };
      }),
    );
    expect(result.records).toEqual(personalRecords(runs));
    expect(result.records.bestEfforts.map((effort) => effort.distanceM)).toEqual([1_000]);
    expect(mergePersonalRecords([])).toEqual(personalRecords([]));
  });
});

// ---------------------------------------------------------------------------------------------------------------
// With the account on a server built from the real server functions (in-memory database)
// ---------------------------------------------------------------------------------------------------------------

type Handler = (url: string, init: RequestInit | undefined) => Promise<Response> | null;

/** The running API over the real server functions. `sessionUser` is the account of the browser cookie. */
function createAccountServer(sessionUser = USER) {
  const fake = createFakeRunDb(() => new Date(TRACK_T0 + 3_600_000));
  const server = {
    fake,
    sessionUser,
    failSyncPosts: false,
    /** Answers before the API (null: let the API answer). */
    intercept: null as Handler | null,
    requests: [] as Array<{ url: string; method: string; owner: string | null }>,
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const owner = new Headers(init?.headers).get(RUN_SYNC_OWNER_HEADER);
      server.requests.push({ url, method, owner });
      const intercepted = server.intercept?.(url, init);
      if (intercepted) return intercepted;
      const userId = server.sessionUser;
      // Same rule as the sync route: a request meant for another account than the session is refused
      if (owner !== null && decodeURIComponent(owner) !== userId) return json({ error: "ACCOUNT_MISMATCH" }, 409);
      const at = new Date(TRACK_T0 + 3_600_000);
      if (method === "POST" && url === "/api/running/sync") {
        if (server.failSyncPosts) return json({ error: "INTERNAL" }, 500);
        const envelope = runSyncEnvelopeSchema.parse(JSON.parse(String(init?.body)));
        return json({ results: await applySyncRequest(fake.db, userId, envelope, at) });
      }
      if (method === "GET" && url.startsWith("/api/running/sessions/")) {
        const session = await getRunSessionDetail(fake.db, userId, decodeURIComponent(url.slice("/api/running/sessions/".length)));
        return session ? json({ session }) : json({ error: "NOT_FOUND" }, 404);
      }
      if (method === "GET" && url.startsWith("/api/running/sessions")) {
        const mode = new URLSearchParams(url.split("?")[1] ?? "").get("mode");
        const sessions = await listRunSessions(fake.db, userId, mode ? { mode: mode as RunConfig["mode"] } : {});
        return json({ sessions });
      }
      if (method === "DELETE" && url === "/api/running/sessions") return json({ deleted: await deleteAllRunSessions(fake.db, userId, at) });
      if (method === "GET" && url === "/api/running/export") return json({ format: "sahafit-running-export", sessions: [] });
      return json({ error: "NOT_FOUND" }, 404);
    }) as unknown as typeof fetch,
  };
  return server;
}

let fakeTime = TRACK_T0 + 7_200_000;
const tick = () => ++fakeTime;

/** A device of `userId`: its own IndexedDB, the real sync client and the history dependencies. */
function createDevice(server: { fetch: typeof fetch }, userId: string | null = USER) {
  const repository = createRunRepository(new IDBFactory());
  const currentUserId = () => userId;
  const sync = createRunSync({ repository, fetch: server.fetch, now: tick, currentUserId, compress: false, random: () => 0.5 });
  const deps: RunHistoryDeps = { repository, sync, fetch: server.fetch, now: tick, requestSync: () => undefined };
  return { repository, sync, deps };
}

/** A clean 600 m run (start, fixes, finish) stored with its finished header (not uploaded). */
async function storeFinishedRun(
  repository: RunHistoryDeps["repository"],
  options: { ownerId?: string | null; config?: RunConfig; records?: RunRecord[] } = {},
): Promise<{ id: string; header: RunSessionHeader }> {
  const id = crypto.randomUUID();
  const config = options.config ?? testRunConfig();
  let records = options.records;
  if (!records) {
    const fixes = toFixes(samplePath([{ kind: "line", lengthM: 600, speedMps: 3 }]));
    const log = createRunLog(0);
    log.event("start", TRACK_T0);
    log.fixes(fixes);
    log.event("finish", fixes[fixes.length - 1].receivedAt);
    records = log.records;
  }
  const header: RunSessionHeader = {
    id,
    ownerId: options.ownerId === undefined ? USER : options.ownerId,
    status: "finished",
    config,
    createdAt: TRACK_T0 - 60_000,
    updatedAt: TRACK_T0 + 300_000,
    summary: replay(records, config).summary,
    manualDistanceM: null,
    title: null,
    note: null,
    feeling: null,
    revision: 1,
    syncedRevision: 0,
    syncState: "pending",
    syncError: null,
    nextSeq: 0,
    lastRecordAt: TRACK_T0,
  };
  await repository.createSession(header);
  await repository.appendRecords(id, records);
  return { id, header };
}

/** A run of the device uploaded to the account. */
async function syncedRun(device: ReturnType<typeof createDevice>) {
  const { id } = await storeFinishedRun(device.repository);
  await device.sync.queueUpsert(id);
  await device.sync.syncNow();
  expect((await device.repository.getSession(id))?.syncState).toBe("synced");
  return id;
}

describe("history and the account", () => {
  it("never shows a run whose deletion has not reached the server yet (list, detail, records)", async () => {
    const server = createAccountServer();
    const phone = createDevice(server);
    const id = await syncedRun(phone);
    // The deletion request fails (5xx): the op waits for its backoff while the server still lists the run
    server.failSyncPosts = true;
    await deleteRun(phone.deps, USER, id, 1);
    await phone.sync.syncNow();
    expect((await phone.repository.listOutbox()).map((op) => op.kind)).toEqual(["delete"]);

    const history = await loadRunHistory(phone.deps, USER, {});
    expect(history.server).toBe("ok");
    expect(history.items).toEqual([]);
    expect(await loadRunDetail(phone.deps, id, USER)).toBeNull();
    expect((await loadRunRecords(phone.deps, USER)).usedRunCount).toBe(0);
    await expect(updateRunMeta(phone.deps, USER, id, { title: "back?" })).rejects.toMatchObject({ code: "not_found" });

    // Once the deletion is on the server, nothing changes for the runner
    server.failSyncPosts = false;
    fakeTime += 3_600_000;
    await phone.sync.syncNow();
    expect((await loadRunHistory(phone.deps, USER, {})).items).toEqual([]);
  });

  it("removes a synced copy that the account deleted elsewhere, never a copy with changes to send", async () => {
    const server = createAccountServer();
    const phone = createDevice(server);
    const laptop = createDevice(server);
    const deletedElsewhere = await syncedRun(phone);
    const notSent = (await storeFinishedRun(phone.repository)).id;
    await deleteRun(laptop.deps, USER, deletedElsewhere, 1);
    await laptop.sync.syncNow();

    // A filtered list is not the whole account: nothing is concluded from it
    const filtered = await loadRunHistory(phone.deps, USER, { mode: "free" });
    expect(filtered.items.map((item) => item.id).sort()).toEqual([deletedElsewhere, notSent].sort());
    expect(await phone.repository.getSession(deletedElsewhere)).not.toBeNull();

    // The server could not confirm (offline for that request): kept
    server.intercept = (url) => (url.endsWith(deletedElsewhere) ? Promise.reject(new TypeError("offline")) : null);
    await loadRunHistory(phone.deps, USER, {});
    expect(await phone.repository.getSession(deletedElsewhere)).not.toBeNull();

    // Complete list + 404 confirmed: the synced copy goes, the run never sent stays
    server.intercept = null;
    const history = await loadRunHistory(phone.deps, USER, {});
    expect(history.items.map((item) => [item.id, item.syncState])).toEqual([[notSent, "pending"]]);
    expect(await phone.repository.getSession(deletedElsewhere)).toBeNull();
    expect((await loadRunRecords(phone.deps, USER)).usedRunCount).toBe(1);
  });

  it("keeps a synced copy that the server still has although its list missed it", async () => {
    const server = createAccountServer();
    const phone = createDevice(server);
    const id = await syncedRun(phone);
    server.intercept = (url, init) =>
      (init?.method ?? "GET") === "GET" && url === "/api/running/sessions" ? Promise.resolve(json({ sessions: [] })) : null;
    const history = await loadRunHistory(phone.deps, USER, {});
    expect(history.items.map((item) => item.id)).toEqual([id]);
    expect(await phone.repository.getSession(id)).not.toBeNull();
  });

  it("opens the newest copy after an edit on another device, and an edit made then reaches the account", async () => {
    const server = createAccountServer();
    const phone = createDevice(server);
    const laptop = createDevice(server);
    const id = await syncedRun(phone);
    await updateRunMeta(laptop.deps, USER, id, { title: "Sortie du laptop" });
    await laptop.sync.syncNow();

    // Known server revision not newer: no request at all
    const before = server.requests.length;
    expect(await refreshRunFromServer(phone.deps, id, USER, { serverRevision: 1 })).toBe(false);
    expect(server.requests.length).toBe(before);
    // The detail shows the laptop title, like the list
    const detail = await loadRunDetail(phone.deps, id, USER);
    expect(detail).toMatchObject({ title: "Sortie du laptop", revision: 2, syncState: "synced" });

    await updateRunMeta(phone.deps, USER, id, { note: "Vent de face" });
    await phone.sync.syncNow();
    const row = server.fake.state.sessions.find((session) => session.id === id);
    expect(row).toMatchObject({ title: "Sortie du laptop", note: "Vent de face", revision: 3 });
    expect(await phone.repository.getSession(id)).toMatchObject({ syncState: "synced", revision: 3, syncedRevision: 3 });
  });

  it("sends an edit made on a copy with changes waiting above the server revision (never acknowledged unsent)", async () => {
    const server = createAccountServer();
    const phone = createDevice(server);
    const laptop = createDevice(server);
    const id = await syncedRun(phone);
    // Phone edit while the server fails (revision 2, not sent), laptop edit on the server (revision 2 too)
    server.failSyncPosts = true;
    await updateRunMeta(phone.deps, USER, id, { feeling: 4 });
    await phone.sync.syncNow();
    server.failSyncPosts = false;
    await updateRunMeta(laptop.deps, USER, id, { title: "Sortie du laptop" });
    await laptop.sync.syncNow();

    // The copy with a change waiting is not replaced (its change would be lost); the next edit goes above the server
    expect(await refreshRunFromServer(phone.deps, id, USER)).toBe(false);
    await updateRunMeta(phone.deps, USER, id, { note: "Vent de face" });
    fakeTime += 3_600_000;
    await phone.sync.syncNow();
    const row = server.fake.state.sessions.find((session) => session.id === id);
    expect(row).toMatchObject({ note: "Vent de face", feeling: 4, revision: 3 });
    expect(await phone.repository.getSession(id)).toMatchObject({ syncState: "synced", revision: 3 });
  });

  it("names the account of the page on every request and uses nothing of another account (409)", async () => {
    const owner = "user a/é";
    const server = createAccountServer(owner);
    const phone = createDevice(server, owner);
    const { id } = await storeFinishedRun(phone.repository, { ownerId: owner });
    await phone.sync.queueUpsert(id);
    await phone.sync.syncNow();
    const serverOnly = crypto.randomUUID();

    // Another account signed in in another tab: the cookie is now B's
    server.sessionUser = "user-b";
    const onStaleSession = vi.fn();
    phone.deps.onStaleSession = onStaleSession;
    const history = await loadRunHistory(phone.deps, owner, {});
    expect(history.server).toBe("account_mismatch");
    // The page is told to check its session again
    expect(onStaleSession).toHaveBeenCalled();
    expect(history.items.map((item) => item.id)).toEqual([id]);
    await expect(loadRunDetail(phone.deps, serverOnly, owner)).rejects.toMatchObject({ code: "account_mismatch" });
    await expect(updateRunMeta(phone.deps, owner, serverOnly, { title: "x" })).rejects.toMatchObject({ code: "account_mismatch" });

    const exported = await exportAllRuns(phone.deps, owner);
    expect(exported.account).toBe("account_mismatch");
    expect(JSON.parse(await exported.blob.text()).account).toBeNull();

    // Nothing is deleted, here or on the server
    expect(await deleteAllRuns(phone.deps, owner)).toEqual({ deletedLocal: 0, server: "account_mismatch", skipped: 0 });
    expect(await phone.repository.getSession(id)).not.toBeNull();
    expect(await listRunSessions(server.fake.db, owner)).toHaveLength(1);

    const apiRequests = server.requests.filter((request) => request.url !== "/api/running/sync");
    expect(apiRequests.length).toBeGreaterThanOrEqual(5);
    for (const request of server.requests) expect(request.owner).toBe(encodeURIComponent(owner));
  });
});

describe("history with a stalled connection", () => {
  /** Connected, but nothing ever comes back. */
  const stalledFetch = (() => new Promise<Response>(() => undefined)) as unknown as typeof fetch;

  it("shows the runs of the device without any request, and the merged list after the deadline", async () => {
    const fetchSpy = vi.fn(stalledFetch);
    const phone = createDevice({ fetch: fetchSpy as unknown as typeof fetch });
    const deps = { ...phone.deps, requestTimeoutMs: 20 };
    const { id } = await storeFinishedRun(phone.repository);
    const local = await loadLocalRunHistory({ repository: phone.repository }, USER, {});
    expect(local.items.map((item) => item.id)).toEqual([id]);
    expect(fetchSpy).not.toHaveBeenCalled();
    // Server part still loading: the device runs are there
    expect(combineRunHistory(local, undefined)).toMatchObject({ server: "pending", items: [{ id }] });

    const history = await loadRunHistory(deps, USER, {});
    expect(history).toMatchObject({ server: "offline", items: [{ id }] });
    expect((await exportAllRuns(deps, USER)).account).toBe("offline");
  });

  it("gives up on an answer whose body never ends", async () => {
    const endless = (async () => new Response(new ReadableStream({ start: () => undefined }), { status: 200 })) as unknown as typeof fetch;
    const phone = createDevice({ fetch: endless });
    await storeFinishedRun(phone.repository);
    const history = await loadRunHistory({ ...phone.deps, bodyTimeoutMs: 20 }, USER, {});
    expect(history.server).toBe("offline");
    expect(history.items).toHaveLength(1);
  });

  it("deletes the runs of the device when the server does not answer, and says the account is not done", async () => {
    const phone = createDevice({ fetch: stalledFetch });
    const { id } = await storeFinishedRun(phone.repository);
    const result = await deleteAllRuns({ ...phone.deps, requestTimeoutMs: 20 }, USER);
    expect(result).toEqual({ deletedLocal: 1, server: "failed", skipped: 0 });
    expect(await phone.repository.getSession(id)).toBeNull();
    expect((await phone.repository.listOutbox()).map((op) => [op.kind, op.sessionId])).toEqual([["delete", id]]);
  });
});

describe("history after an engine change", () => {
  it("replays a run whose cached summary comes from another engine, so the list agrees with the detail", async () => {
    const phone = createDevice({ fetch: (() => Promise.reject(new TypeError("offline"))) as unknown as typeof fetch });
    const { id, header } = await storeFinishedRun(phone.repository, { ownerId: null });
    const older = { ...header.summary!, algorithmVersion: "run-engine-0", distanceM: header.summary!.distanceM * 1.08 };
    await phone.repository.updateSession(id, { summary: older });

    const list = await loadRunHistory(phone.deps, null, {});
    const detail = await loadRunDetail(phone.deps, id, null);
    expect(list.items[0].distanceM).toBeCloseTo(detail!.summary.distanceM, 9);
    // The fresh summary is cached (no new revision: nothing to upload)
    const stored = await phone.repository.getSession(id);
    expect(stored?.summary?.algorithmVersion).toBe(RUN_ALGORITHM_VERSION);
    expect(stored?.revision).toBe(1);
  });
});

describe("manual treadmill distance", () => {
  it("refuses a distance out of 10 m..100 km or faster than 30 km/h over the active time", () => {
    expect(manualDistanceProblem(2_500, 16_000)).toBe("too_fast");
    expect(manualDistanceProblem(5_000, 25 * 60_000)).toBeNull();
    // Exactly 30 km/h is accepted
    expect(manualDistanceProblem(500, 60_000)).toBeNull();
    expect(manualDistanceProblem(501, 60_000)).toBe("too_fast");
    expect(manualDistanceProblem(1_000, 0)).toBe("too_fast");
    expect(manualDistanceProblem(5, 600_000)).toBe("out_of_range");
    expect(manualDistanceProblem(100_001, 100 * 3_600_000)).toBe("out_of_range");
    expect(manualDistanceProblem(Number.NaN, 600_000)).toBe("out_of_range");
  });

  it("does not store an absurd distance typed after a short treadmill run", async () => {
    const env = newEnv();
    const id = await recordRun(env, { config: runConfig({ mode: "treadmill" }), seconds: 16 });
    const { deps } = historyDeps(env);
    await expect(setManualDistance(deps, USER, id, 2_500)).rejects.toMatchObject({ code: "manual_distance_too_fast" });
    expect((await env.repository.getSession(id))?.manualDistanceM).toBeNull();
    await setManualDistance(deps, USER, id, 50);
    expect((await env.repository.getSession(id))?.manualDistanceM).toBe(50);
    await expect(setManualDistance(deps, USER, id, 150_000)).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("guest run attached from its detail", () => {
  it("attaches only the run asked for", async () => {
    const env = newEnv();
    const first = await recordRun(env, { ownerId: null });
    const second = await recordRun(env, { ownerId: null });
    const { deps, sync } = historyDeps(env);
    expect(await attachGuestRuns(deps, USER, [second])).toBe(1);
    expect((await env.repository.getSession(second))?.ownerId).toBe(USER);
    expect((await env.repository.getSession(first))?.ownerId).toBeNull();
    expect(sync.queueUpsert).toHaveBeenCalledWith(second);
    expect(sync.queueUpsert).not.toHaveBeenCalledWith(first);
  });
});
