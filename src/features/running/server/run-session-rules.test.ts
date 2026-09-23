import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";

import { makeFixTuple, makePayload, makeSummary, T0 } from "../sync/test-fixtures";
import { runSessionPayloadSchema } from "../sync/run-sync.schema";
import {
  chunkFixes,
  decideDelete,
  decideUpsert,
  eventRows,
  joinChunks,
  sessionColumns,
  tombstoneColumns,
  tombstoneRevision,
} from "./run-session-rules";

const existing = (overrides: Partial<{ userId: string; revision: number; deletedAt: Date | null }> = {}) => ({
  userId: "user-a",
  revision: 3,
  deletedAt: null,
  clientUpdatedAt: new Date(T0),
  ...overrides,
});

describe("decideUpsert", () => {
  it("creates a run the server has never seen", () => {
    expect(decideUpsert(null, "user-a", { revision: 1 })).toBe("create");
  });

  it("answers not_found for a run of another account, whatever the revision", () => {
    expect(decideUpsert(existing({ userId: "user-b" }), "user-a", { revision: 99 })).toBe("not_found");
    expect(decideUpsert(existing({ userId: "user-b", deletedAt: new Date(T0) }), "user-a", { revision: 99 })).toBe("not_found");
  });

  it("never resurrects a deleted run", () => {
    expect(decideUpsert(existing({ deletedAt: new Date(T0) }), "user-a", { revision: 99 })).toBe("deleted");
  });

  it("ignores an older or identical revision and updates a newer one", () => {
    expect(decideUpsert(existing(), "user-a", { revision: 2 })).toBe("unchanged");
    expect(decideUpsert(existing(), "user-a", { revision: 3 })).toBe("unchanged");
    expect(decideUpsert(existing(), "user-a", { revision: 4 })).toBe("update");
  });
});

describe("decideDelete", () => {
  it("covers every case", () => {
    expect(decideDelete(null, "user-a")).toBe("create_tombstone");
    expect(decideDelete(existing({ userId: "user-b" }), "user-a")).toBe("not_found");
    expect(decideDelete(existing({ deletedAt: new Date(T0) }), "user-a")).toBe("already_deleted");
    expect(decideDelete(existing(), "user-a")).toBe("tombstone");
  });

  it("stores a tombstone revision above the server one and at least the client one", () => {
    expect(tombstoneRevision(null, 4)).toBe(4);
    expect(tombstoneRevision(3, 2)).toBe(4);
    expect(tombstoneRevision(3, 7)).toBe(7);
  });
});

describe("column mapping", () => {
  it("takes the columns from the validated summary, rounding only INTEGER columns", () => {
    const summary = makeSummary({ elapsedMs: 1_800_000.6, activeMs: 1_799_999.4, observedMs: 1_790_000, movingMs: null });
    const payload = runSessionPayloadSchema.parse(
      makePayload({ summary: { ...summary, steps: { ...summary.steps, source: "distance_estimate", count: 4_210.7 } } }),
    );
    const columns = sessionColumns(payload);
    expect(columns).toMatchObject({
      revision: 1,
      mode: "free",
      status: "finished",
      title: "Footing du matin",
      feeling: 4,
      elapsedMs: 1_800_001,
      activeMs: 1_799_999,
      observedMs: 1_790_000,
      movingMs: null,
      distanceM: 6_000.5,
      distanceSource: "gps",
      activeKcal: 350.25,
      calorieStatus: "estimated",
      weightKg: 70,
      steps: 4_211,
      stepSource: "distance_estimate",
    });
    expect(columns.startedAt).toEqual(new Date(T0));
    expect(columns.endedAt).toEqual(new Date(T0 + 1_800_000));
    // The exact values stay in the summary JSON
    expect((columns.summary as { elapsedMs: number }).elapsedMs).toBe(1_800_000.6);
  });

  it("empties every personal value in a tombstone", () => {
    const now = new Date(T0);
    const columns = tombstoneColumns(now);
    expect(columns).toMatchObject({ deletedAt: now, title: null, note: null, feeling: null, weightKg: null, activeKcal: null });
    expect(columns).toMatchObject({ steps: null, manualDistanceM: null, movingMs: null, avgPaceSecPerKm: null });
    expect(columns.config).toEqual({});
    expect(columns.summary).toEqual({});
    expect(columns.stepSamples).toBe(Prisma.DbNull);
    expect(columns.startedAt).toBe(now);
  });

  it("cuts fixes in chunks of 1 000 in seq order and joins them back", () => {
    const fixes = Array.from({ length: 2_345 }, (_, index) => makeFixTuple(2_345 - index));
    const chunks = chunkFixes("run", fixes);
    expect(chunks.map((chunk) => [chunk.chunkIndex, chunk.pointCount])).toEqual([
      [0, 1_000],
      [1, 1_000],
      [2, 345],
    ]);
    const stored = chunks.reverse().map((chunk) => ({ chunkIndex: chunk.chunkIndex, points: chunk.points as Prisma.JsonValue }));
    const joined = joinChunks(stored);
    expect(joined.map((fix) => fix[0])).toEqual(Array.from({ length: 2_345 }, (_, index) => index + 1));
    expect(chunkFixes("run", [])).toEqual([]);
  });

  it("maps events with dates and optional data", () => {
    expect(eventRows("run", [{ seq: 0, type: "start", at: T0 }, { seq: 1, type: "auto_pause", at: T0 + 5, data: { since: T0 + 1 } }])).toEqual([
      { sessionId: "run", seq: 0, type: "start", at: new Date(T0) },
      { sessionId: "run", seq: 1, type: "auto_pause", at: new Date(T0 + 5), data: { since: T0 + 1 } },
    ]);
  });
});
