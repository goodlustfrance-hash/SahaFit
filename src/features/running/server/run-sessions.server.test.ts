import { afterEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

import { makeFixTuple, makePayload, makeSummary, T0, testUuid } from "../sync/test-fixtures";
import { runSessionPayloadSchema } from "../sync/run-sync.schema";
import { createFakeRunDb } from "./test-run-db";
import {
  applySyncRequest,
  deleteAllRunSessions,
  deleteRunSession,
  exportRunSessions,
  getRunSessionDetail,
  isRejectedByDatabase,
  listRunSessions,
  upsertRunSession,
} from "./run-sessions.server";

import type { RunSessionPayload } from "../sync/run-sync.schema";
import type { RunSessionsDb } from "./run-sessions.server";

const NOW = new Date(T0 + 86_400_000);
const parsed = (overrides: Partial<RunSessionPayload> = {}) => runSessionPayloadSchema.parse(makePayload(overrides));
const manyFixes = (count: number) => Array.from({ length: count }, (_, index) => makeFixTuple(index + 10));

describe("upsertRunSession", () => {
  it("creates the run with its events and fix chunks in one transaction", async () => {
    const fake = createFakeRunDb(() => NOW);
    const result = await upsertRunSession(fake.db, "user-a", parsed({ fixes: manyFixes(2_500) }));
    expect(result).toEqual({ id: testUuid(1), kind: "session", status: "ok", revision: 1 });
    expect(fake.state.sessions).toHaveLength(1);
    expect(fake.state.sessions[0]).toMatchObject({ userId: "user-a", revision: 1, deletedAt: null, distanceM: 6_000.5 });
    expect(fake.state.events).toHaveLength(2);
    expect(fake.state.chunks.map((chunk) => chunk.pointCount)).toEqual([1_000, 1_000, 500]);
    expect(fake.transactionCount()).toBe(1);
  });

  it("replays idempotently, ignores older copies and applies newer revisions", async () => {
    const fake = createFakeRunDb(() => NOW);
    await upsertRunSession(fake.db, "user-a", parsed({ revision: 2 }));
    expect(await upsertRunSession(fake.db, "user-a", parsed({ revision: 2 }))).toMatchObject({ status: "unchanged", revision: 2 });
    expect(await upsertRunSession(fake.db, "user-a", parsed({ revision: 1, title: "old" }))).toMatchObject({ status: "unchanged", revision: 2 });
    expect(fake.state.sessions[0].title).toBe("Footing du matin");

    const update = await upsertRunSession(fake.db, "user-a", parsed({ revision: 3, title: "Renommé", fixes: manyFixes(1_001) }));
    expect(update).toEqual({ id: testUuid(1), kind: "session", status: "ok", revision: 3 });
    expect(fake.state.sessions[0]).toMatchObject({ revision: 3, title: "Renommé" });
    // The log is replaced, never duplicated
    expect(fake.state.events).toHaveLength(2);
    expect(fake.state.chunks.map((chunk) => chunk.pointCount)).toEqual([1_000, 1]);
  });

  it("never reveals nor modifies the run of another account", async () => {
    const fake = createFakeRunDb(() => NOW);
    await upsertRunSession(fake.db, "user-b", parsed({ title: "B" }));
    const result = await upsertRunSession(fake.db, "user-a", parsed({ revision: 5, title: "A" }));
    expect(result).toEqual({ id: testUuid(1), kind: "session", status: "not_found", revision: null });
    expect(fake.state.sessions[0]).toMatchObject({ userId: "user-b", title: "B", revision: 1 });
  });

  it("answers deleted for an upload of a deleted run", async () => {
    const fake = createFakeRunDb(() => NOW);
    await upsertRunSession(fake.db, "user-a", parsed());
    await deleteRunSession(fake.db, "user-a", { id: testUuid(1), revision: 2 }, NOW);
    const result = await upsertRunSession(fake.db, "user-a", parsed({ revision: 10 }));
    expect(result).toEqual({ id: testUuid(1), kind: "session", status: "deleted", revision: 2 });
    expect(fake.state.sessions[0]).toMatchObject({ deletedAt: NOW, title: null });
    expect(fake.state.events).toEqual([]);
  });

  it("decides again when another upload changed the run in between", async () => {
    const fake = createFakeRunDb(() => NOW);
    await upsertRunSession(fake.db, "user-a", parsed({ revision: 1 }));
    // Another request stores revision 5 between our read and our conditional update
    fake.beforeNextTransaction(() => {
      fake.state.sessions[0].revision = 5;
    });
    const result = await upsertRunSession(fake.db, "user-a", parsed({ revision: 3 }));
    expect(result).toMatchObject({ status: "unchanged", revision: 5 });
    expect(fake.state.sessions[0].revision).toBe(5);
  });

  it("rolls the whole write back when part of it fails", async () => {
    const fake = createFakeRunDb(() => NOW);
    // Two events with the same seq violate the unique (sessionId, seq): nothing of the run must remain
    const payload = { ...parsed(), events: [{ seq: 0, type: "start" as const, at: T0 }, { seq: 0, type: "finish" as const, at: T0 + 1 }] };
    await expect(upsertRunSession(fake.db, "user-a", payload)).rejects.toThrow();
    expect(fake.state.sessions).toEqual([]);
    expect(fake.state.events).toEqual([]);
  });
});

describe("deleteRunSession", () => {
  it("turns a run into a tombstone without personal data and removes its log", async () => {
    const fake = createFakeRunDb(() => NOW);
    await upsertRunSession(fake.db, "user-a", parsed({ revision: 3, note: "genou douloureux", fixes: manyFixes(10) }));
    const result = await deleteRunSession(fake.db, "user-a", { id: testUuid(1), revision: 4 }, NOW);
    expect(result).toEqual({ id: testUuid(1), kind: "deletion", status: "ok", revision: 4 });
    expect(fake.state.sessions[0]).toMatchObject({
      deletedAt: NOW,
      revision: 4,
      title: null,
      note: null,
      weightKg: null,
      config: {},
      summary: {},
      stepSamples: null,
      startedAt: NOW,
    });
    expect(fake.state.events).toEqual([]);
    expect(fake.state.chunks).toEqual([]);

    // Deleting again is an idempotent replay
    expect(await deleteRunSession(fake.db, "user-a", { id: testUuid(1), revision: 4 }, NOW)).toMatchObject({ status: "unchanged", revision: 4 });
  });

  it("stores a tombstone for an unknown id so that an old copy cannot come back", async () => {
    const fake = createFakeRunDb(() => NOW);
    expect(await deleteRunSession(fake.db, "user-a", { id: testUuid(7), revision: 2 }, NOW)).toMatchObject({ status: "ok", revision: 2 });
    expect(await upsertRunSession(fake.db, "user-a", parsed({ id: testUuid(7), revision: 1 }))).toMatchObject({ status: "deleted" });
    expect(await listRunSessions(fake.db, "user-a")).toEqual([]);
  });

  it("answers not_found for another account and changes nothing", async () => {
    const fake = createFakeRunDb(() => NOW);
    await upsertRunSession(fake.db, "user-b", parsed());
    expect(await deleteRunSession(fake.db, "user-a", { id: testUuid(1), revision: 9 }, NOW)).toEqual({
      id: testUuid(1),
      kind: "deletion",
      status: "not_found",
      revision: null,
    });
    expect(fake.state.sessions[0]).toMatchObject({ deletedAt: null, userId: "user-b" });
  });
});

describe("applySyncRequest", () => {
  it("validates each session on its own and answers invalid without values", async () => {
    const fake = createFakeRunDb(() => NOW);
    const invalid = { ...makePayload({ id: testUuid(2) }), fixes: [makeFixTuple(10, { 3: 123.456 })] };
    const results = await applySyncRequest(
      fake.db,
      "user-a",
      { sessions: [makePayload(), invalid], deletions: [{ id: testUuid(3), revision: 1 }] },
      NOW,
    );
    expect(results.map((result) => [result.id, result.kind, result.status])).toEqual([
      [testUuid(1), "session", "ok"],
      [testUuid(2), "session", "invalid"],
      [testUuid(3), "deletion", "ok"],
    ]);
    expect(results[1].issues).toContainEqual({ path: "fixes.0.3", code: "too_big" });
    expect(JSON.stringify(results)).not.toContain("123.456");
    expect(fake.state.sessions.map((row) => row.id).sort()).toEqual([testUuid(1), testUuid(3)]);
  });
});

describe("applySyncRequest: a run the database refuses", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** How Prisma reports a PostgreSQL error it has no code for (message shape of Prisma 6). */
  const postgresError = (code: string, message: string) =>
    new Prisma.PrismaClientUnknownRequestError(
      "Error occurred during query execution:\nConnectorError(ConnectorError { user_facing_error: None, kind: QueryError(PostgresError { " +
        `code: "${code}", message: "${message}", severity: "ERROR", detail: None, column: None, hint: None }), transient: false })`,
      { clientVersion: "test" },
    );

  /** The fake database with the PostgreSQL rules the fake does not have: `refuse` decides per written row. */
  function refusing(db: RunSessionsDb, refuse: (data: unknown) => Error | null): RunSessionsDb {
    const guard = <T extends object>(table: T): T =>
      new Proxy(table, {
        get(target, key, receiver) {
          const original = Reflect.get(target, key, receiver);
          if (typeof original !== "function" || !["create", "createMany", "updateMany"].includes(String(key))) return original;
          return async (args: { data: unknown }) => {
            const error = refuse(args.data);
            if (error) throw error;
            return (original as (value: unknown) => unknown).call(target, args);
          };
        },
      });
    const guarded = (client: RunSessionsDb) => ({
      runSession: guard(client.runSession),
      runSessionEvent: guard(client.runSessionEvent),
      runTrackChunk: guard(client.runTrackChunk),
    });
    return {
      ...guarded(db),
      $transaction: (body: (tx: unknown) => Promise<unknown>, options?: unknown) =>
        (db.$transaction as unknown as (run: (tx: unknown) => Promise<unknown>, options?: unknown) => Promise<unknown>)(
          (tx) => body({ ...(tx as object), ...guarded(tx as RunSessionsDb) }),
          options,
        ),
    } as unknown as RunSessionsDb;
  }

  /** PostgreSQL: no U+0000 in TEXT (22021) nor in jsonb (22P05). */
  const postgresNulRule = (data: unknown) =>
    JSON.stringify(data ?? null).includes("\\u0000") ? postgresError("22021", "invalid byte sequence for encoding UTF8: 0x00") : null;

  it("answers invalid for a run with U+0000 and still stores the other run of the request", async () => {
    const fake = createFakeRunDb(() => NOW);
    const db = refusing(fake.db, postgresNulRule);
    const poison = makePayload({ id: testUuid(1), note: "genou\u0000" });
    const good = makePayload({ id: testUuid(2) });
    const results = await applySyncRequest(db, "user-a", { sessions: [poison, good], deletions: [] }, NOW);
    expect(results.map((result) => [result.id, result.status])).toEqual([
      [testUuid(1), "invalid"],
      [testUuid(2), "ok"],
    ]);
    expect(results[0].issues).toEqual([{ path: "note", code: "custom" }]);
    expect(fake.state.sessions.map((row) => row.id)).toEqual([testUuid(2)]);
  });

  it("answers invalid for a run the database refuses, logs only the kind of error, and answers the others", async () => {
    const fake = createFakeRunDb(() => NOW);
    // A value the shared schema lets through but the database refuses (data exception, SQLSTATE class 22)
    const db = refusing(fake.db, (data) =>
      JSON.stringify(data ?? null).includes("Refusé 48.8566") ? postgresError("22P05", "unsupported Unicode escape sequence") : null,
    );
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const results = await applySyncRequest(
      db,
      "user-a",
      {
        sessions: [makePayload({ id: testUuid(1) }), makePayload({ id: testUuid(2), title: "Refusé 48.8566" }), makePayload({ id: testUuid(3) })],
        deletions: [{ id: testUuid(4), revision: 1 }],
      },
      NOW,
    );
    expect(results.map((result) => [result.id, result.kind, result.status])).toEqual([
      [testUuid(1), "session", "ok"],
      [testUuid(2), "session", "invalid"],
      [testUuid(3), "session", "ok"],
      [testUuid(4), "deletion", "ok"],
    ]);
    expect(results[1]).toMatchObject({ revision: 1, issues: [{ path: "", code: "rejected_by_database" }] });
    // The failed write left nothing behind
    expect(fake.state.sessions.map((row) => row.id).sort()).toEqual([testUuid(1), testUuid(3), testUuid(4)]);
    expect(fake.state.events.every((event) => event.sessionId !== testUuid(2))).toBe(true);
    expect(errors).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(errors.mock.calls)).not.toContain("48.8566");
    expect(JSON.stringify(errors.mock.calls)).toContain("PrismaClientUnknownRequestError");
  });

  it("fails the whole request when the database itself fails (the client retries it later)", async () => {
    const fake = createFakeRunDb(() => NOW);
    const db = refusing(fake.db, () => postgresError("57P01", "terminating connection due to administrator command"));
    await expect(applySyncRequest(db, "user-a", { sessions: [makePayload()], deletions: [] }, NOW)).rejects.toBeInstanceOf(
      Prisma.PrismaClientUnknownRequestError,
    );
  });

  it("tells a refused value from a failure of the database", () => {
    const known = (code: string) => new Prisma.PrismaClientKnownRequestError("failed", { code, clientVersion: "test" });
    expect(isRejectedByDatabase(postgresError("22021", "invalid byte sequence for encoding"))).toBe(true);
    expect(isRejectedByDatabase(postgresError("22P05", "unsupported Unicode escape sequence"))).toBe(true);
    const withoutCode = new Prisma.PrismaClientUnknownRequestError("invalid byte sequence for encoding \"UTF8\": 0x00", { clientVersion: "test" });
    expect(isRejectedByDatabase(withoutCode)).toBe(true);
    expect(isRejectedByDatabase(new Prisma.PrismaClientValidationError("Invalid value", { clientVersion: "test" }))).toBe(true);
    expect(isRejectedByDatabase(known("P2000"))).toBe(true);
    expect(isRejectedByDatabase(known("P2020"))).toBe(true);

    expect(isRejectedByDatabase(postgresError("57P01", "terminating connection due to administrator command"))).toBe(false);
    expect(isRejectedByDatabase(postgresError("40001", "could not serialize access"))).toBe(false);
    expect(isRejectedByDatabase(known("P1001"))).toBe(false);
    expect(isRejectedByDatabase(known("P2024"))).toBe(false);
    expect(isRejectedByDatabase(known("P2028"))).toBe(false);
    expect(isRejectedByDatabase(new Error("socket hang up"))).toBe(false);
  });
});

describe("reading", () => {
  const seed = async () => {
    const fake = createFakeRunDb(() => NOW);
    const at = (days: number) => T0 + days * 86_400_000;
    await upsertRunSession(fake.db, "user-a", parsed({ id: testUuid(1), summary: makeSummary({ startedAt: at(0) }) }));
    await upsertRunSession(
      fake.db,
      "user-a",
      parsed({ id: testUuid(2), mode: "treadmill", config: { ...makePayload().config, mode: "treadmill" }, summary: makeSummary({ startedAt: at(2) }) }),
    );
    await upsertRunSession(fake.db, "user-a", parsed({ id: testUuid(3), summary: makeSummary({ startedAt: at(4) }), fixes: manyFixes(1_200) }));
    await upsertRunSession(fake.db, "user-b", parsed({ id: testUuid(4), summary: makeSummary({ startedAt: at(1) }) }));
    await deleteRunSession(fake.db, "user-a", { id: testUuid(5), revision: 1 }, NOW);
    return { fake, at };
  };

  it("lists the runs of the user only, newest first, with filters", async () => {
    const { fake, at } = await seed();
    const all = await listRunSessions(fake.db, "user-a");
    expect(all.map((item) => item.id)).toEqual([testUuid(3), testUuid(2), testUuid(1)]);
    expect(all[0]).toMatchObject({ startedAt: at(4), distanceM: 6_000.5, calorieStatus: "estimated", activeKcal: 350.25 });
    expect("summary" in all[0]).toBe(false);

    expect((await listRunSessions(fake.db, "user-a", { from: at(1), to: at(4) })).map((item) => item.id)).toEqual([testUuid(2)]);
    expect((await listRunSessions(fake.db, "user-a", { mode: "treadmill" })).map((item) => item.id)).toEqual([testUuid(2)]);
  });

  it("returns a run with its log reassembled, and nothing for other users or deleted runs", async () => {
    const { fake } = await seed();
    const detail = await getRunSessionDetail(fake.db, "user-a", testUuid(3));
    expect(detail?.fixes.map((fix) => fix[0])).toEqual(manyFixes(1_200).map((fix) => fix[0]));
    expect(detail?.events).toEqual(makePayload().events);
    expect(detail?.summary).toMatchObject({ distanceM: 6_000.5 });
    expect(await getRunSessionDetail(fake.db, "user-a", testUuid(4))).toBeNull();
    expect(await getRunSessionDetail(fake.db, "user-a", testUuid(5))).toBeNull();
  });

  it("exports every run of the user as one JSON document", async () => {
    const { fake } = await seed();
    let text = "";
    for await (const piece of exportRunSessions(fake.db, "user-a", NOW)) text += piece;
    const document = JSON.parse(text) as { format: string; sessions: Array<{ id: string; fixes: unknown[] }> };
    expect(document.format).toBe("sahafit-running-export");
    expect(document.sessions.map((session) => session.id)).toEqual([testUuid(1), testUuid(2), testUuid(3)]);
    expect(document.sessions[2].fixes).toHaveLength(1_200);

    let empty = "";
    for await (const piece of exportRunSessions(fake.db, "nobody", NOW)) empty += piece;
    expect(JSON.parse(empty).sessions).toEqual([]);
  });

  it("deletes every run of the user, and only theirs", async () => {
    const { fake } = await seed();
    expect(await deleteAllRunSessions(fake.db, "user-a", NOW)).toBe(3);
    expect(await listRunSessions(fake.db, "user-a")).toEqual([]);
    expect(fake.state.chunks.every((chunk) => chunk.sessionId === testUuid(4))).toBe(true);
    expect(fake.state.events.every((event) => event.sessionId === testUuid(4))).toBe(true);
    expect((await listRunSessions(fake.db, "user-b")).map((item) => item.id)).toEqual([testUuid(4)]);
    expect(fake.state.sessions.find((row) => row.id === testUuid(1))).toMatchObject({ revision: 2, title: null, deletedAt: NOW });
    expect(await deleteAllRunSessions(fake.db, "user-a", NOW)).toBe(0);
  });
});
