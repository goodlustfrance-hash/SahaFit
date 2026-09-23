import { afterEach, describe, expect, it, vi } from "vitest";

import { buildSyncPayload } from "../sync/build-sync-payload";
import { outboxId } from "../storage/run-repository";
import { replay } from "../model/track-engine";
import { personalRecords } from "../model/records";
import { createRunner, createTrackerEnv, runConfig, USER } from "./test-utils/fake-services";
import {
  attachGuestRuns,
  buildRunDetail,
  deleteRun,
  loadRunDetail,
  loadRunHistory,
  loadRunRecords,
  matchesFilters,
  mergeHistory,
  mergePersonalRecords,
  recordsFromServerDetail,
  RunHistoryError,
  serverToHistoryItem,
  setManualDistance,
  updateRunMeta,
} from "./run-history-core";

import type { RunSessionDetail, RunSessionListItem } from "../server/run-sessions.server";
import type { RunConfig } from "../model/types";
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
