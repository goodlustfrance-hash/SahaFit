import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeHeader, makeSummary, T0 } from "./test-fixtures";
import { runSessionPayloadSchema } from "./run-sync.schema";
import { buildSyncPayload, orderRecords, RunSyncBuildError } from "./build-sync-payload";

import type { FixStatus, RunFixRecord, RunRecord, RunSummary, TrackPoint } from "../model/types";

/**
 * The engine (track-engine.ts) is tested on its own: here replay() is replaced by a stub so that these tests check
 * only the mapping of the log to the upload format.
 */
const replayResult: { summary: RunSummary; track: TrackPoint[]; statuses: Map<number, FixStatus> } = {
  summary: makeSummary(),
  track: [],
  statuses: new Map(),
};
const replay = vi.fn((..._args: unknown[]) => replayResult);

vi.mock("../model/track-engine", () => ({ replay: (...args: unknown[]) => replay(...args) }));

const latOf = (seq: number) => 48.85 + seq * 1e-4;

const fix = (seq: number, overrides: Partial<RunFixRecord> = {}): RunFixRecord => ({
  kind: "fix",
  seq,
  timestamp: T0 + seq * 1_000,
  receivedAt: T0 + seq * 1_000 + 30,
  lat: latOf(seq),
  lon: 2.35,
  accuracy: 4,
  altitude: 35,
  altitudeAccuracy: 3,
  speed: 3.2,
  heading: 90,
  ...overrides,
});

const point = (seq: number, segment: number): TrackPoint => ({
  seq,
  t: T0 + seq * 1_000,
  lat: 48.85,
  lon: 2.35,
  sLat: 48.85,
  sLon: 2.35,
  accuracy: 4,
  altitude: null,
  segment,
  distanceM: 0,
  activeMs: 0,
});

beforeEach(() => {
  replay.mockClear();
  replayResult.summary = makeSummary();
  replayResult.track = [];
  replayResult.statuses = new Map();
});

describe("buildSyncPayload", () => {
  it("maps the log to the upload format with engine statuses and segments", () => {
    const records: RunRecord[] = [
      { kind: "event", seq: 0, type: "start", at: T0 },
      fix(1),
      fix(2, { speed: 0, heading: null, altitude: null, altitudeAccuracy: null, accuracy: null }),
      { kind: "steps", seq: 3, at: T0 + 3_000, total: 120, source: "native", baseline: true },
      fix(4),
      { kind: "event", seq: 5, type: "auto_pause", at: T0 + 5_000, data: { since: T0 + 4_500 } },
      { kind: "event", seq: 6, type: "finish", at: T0 + 6_000 },
    ];
    replayResult.track = [point(1, 0), point(2, 0)];
    replayResult.statuses = new Map<number, FixStatus>([
      [1, "accepted"],
      [2, "accepted"],
      [4, "jump"],
    ]);
    const header = makeHeader({ revision: 3, title: "  Sortie  ", note: "   ", feeling: 5, manualDistanceM: null });

    const payload = buildSyncPayload(header, records);

    expect(replay).toHaveBeenCalledTimes(1);
    expect(replay.mock.calls[0][1]).toBe(header.config);
    expect(replay.mock.calls[0][2]).toEqual({ manualDistanceM: null });
    expect(payload.summary).toBe(replayResult.summary);
    expect(payload).toMatchObject({ id: header.id, revision: 3, mode: "free", status: "finished", title: "Sortie", note: null, feeling: 5 });
    expect(payload.clientCreatedAt).toBe(header.createdAt);
    expect(payload.clientUpdatedAt).toBe(header.updatedAt);
    expect(payload.events).toEqual([
      { seq: 0, type: "start", at: T0 },
      { seq: 5, type: "auto_pause", at: T0 + 5_000, data: { since: T0 + 4_500 } },
      { seq: 6, type: "finish", at: T0 + 6_000 },
    ]);
    expect(payload.fixes).toEqual([
      [1, T0 + 1_000, T0 + 1_030, latOf(1), 2.35, 4, 35, 3, 3.2, 90, "accepted", 0],
      [2, T0 + 2_000, T0 + 2_030, latOf(2), 2.35, null, null, null, 0, null, "accepted", 0],
      [4, T0 + 4_000, T0 + 4_030, latOf(4), 2.35, 4, 35, 3, 3.2, 90, "jump", null],
    ]);
    expect(payload.steps).toEqual([[3, T0 + 3_000, 120, "native", true]]);
    expect(runSessionPayloadSchema.safeParse(payload).success).toBe(true);
  });

  it("orders by seq and keeps the first copy of a seq", () => {
    const records: RunRecord[] = [fix(3), fix(1), { ...fix(1), lat: 10 }, { kind: "event", seq: 0, type: "start", at: T0 }];
    expect(orderRecords(records).map((record) => record.seq)).toEqual([0, 1, 3]);
    expect((orderRecords(records)[1] as RunFixRecord).lat).toBe(fix(1).lat);

    const payload = buildSyncPayload(makeHeader(), records);
    expect(payload.fixes.map((tuple) => tuple[0])).toEqual([1, 3]);
    const replayed = replay.mock.calls[0][0] as RunRecord[];
    expect(replayed.map((record) => record.seq)).toEqual([0, 1, 3]);
  });

  it("never invents values: optional values out of range become null, unrepresentable fixes are left out", () => {
    const records: RunRecord[] = [
      fix(1, { speed: -1, heading: Number.NaN, altitude: Number.POSITIVE_INFINITY, altitudeAccuracy: -2 }),
      fix(2, { lat: Number.NaN }),
      fix(3, { lat: 95 }),
      fix(4, { accuracy: -5 }),
      fix(5, { timestamp: Number.NaN }),
      fix(6, { lat: 0, lon: 0 }),
      { kind: "steps", seq: 7, at: T0, total: Number.NaN, source: "motion" },
    ];
    replayResult.statuses = new Map<number, FixStatus>([
      [1, "accepted"],
      [2, "invalid"],
      [3, "invalid"],
      [4, "invalid"],
      [5, "invalid"],
      [6, "invalid"],
    ]);
    const payload = buildSyncPayload(makeHeader(), records);
    expect(payload.fixes).toEqual([
      [1, T0 + 1_000, T0 + 1_030, latOf(1), 2.35, 4, null, null, null, null, "accepted", null],
      [6, T0 + 6_000, T0 + 6_030, 0, 0, 4, 35, 3, 3.2, 90, "invalid", null],
    ]);
    expect(payload.steps).toEqual([]);
    expect(JSON.stringify(payload)).not.toContain("NaN");
    expect(runSessionPayloadSchema.safeParse(payload).success).toBe(true);
  });

  it("marks a fix the engine did not classify (after the finish) as paused", () => {
    const payload = buildSyncPayload(makeHeader(), [fix(1)]);
    expect(payload.fixes[0][10]).toBe("paused");
  });

  it("refuses a run that is not finished, in the header or in the log", () => {
    expect(() => buildSyncPayload(makeHeader({ status: "paused" }), [])).toThrow(RunSyncBuildError);
    expect(replay).not.toHaveBeenCalled();
    replayResult.summary = makeSummary({ status: "paused" });
    expect(() => buildSyncPayload(makeHeader(), [])).toThrow(RunSyncBuildError);
  });

  it("removes from the title and note the characters PostgreSQL cannot store (a pasted U+0000, half an emoji)", () => {
    const header = makeHeader({ title: "Sortie\u0000 \ud83c\udfc3", note: "\u0000genou \ud83c", feeling: 3 });
    const payload = buildSyncPayload(header, []);
    expect(payload.title).toBe("Sortie \ud83c\udfc3");
    expect(payload.note).toBe("genou \ufffd");
    expect(buildSyncPayload(makeHeader({ title: " \u0000 " }), []).title).toBeNull();
    expect(runSessionPayloadSchema.safeParse(payload).success).toBe(true);
  });

  it("passes the manual distance of a treadmill run to the engine", () => {
    const header = makeHeader({ manualDistanceM: 5_000, config: { ...makeHeader().config, mode: "treadmill" } });
    const payload = buildSyncPayload(header, []);
    expect(replay.mock.calls[0][2]).toEqual({ manualDistanceM: 5_000 });
    expect(payload.mode).toBe("treadmill");
    expect(payload.manualDistanceM).toBe(5_000);
  });
});
