import { afterEach, describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";

import { makeHeader, T0, testUuid } from "../sync/test-fixtures";
import { createRunRepository, outboxId, RunStorageError } from "./run-repository";
import { RUN_DB_NAME, toRunStorageError } from "./run-db";

import type { RunRecord } from "../model/types";
import type { OutboxOp } from "./run-repository";

const fix = (seq: number, receivedAt = T0 + seq * 1_000): RunRecord => ({
  kind: "fix",
  seq,
  timestamp: receivedAt - 50,
  receivedAt,
  lat: 48.85,
  lon: 2.35,
  accuracy: 5,
  altitude: null,
  altitudeAccuracy: null,
  speed: 0,
  heading: null,
});

const event = (seq: number, type: "start" | "pause" | "finish", at: number): RunRecord => ({ kind: "event", seq, type, at });

const op = (overrides: Partial<OutboxOp> = {}): OutboxOp => ({
  id: outboxId("upsert", testUuid(1)),
  kind: "upsert",
  sessionId: testUuid(1),
  ownerId: "user-a",
  revision: 1,
  attempts: 0,
  nextAttemptAt: T0,
  lastError: null,
  createdAt: T0,
  ...overrides,
});

const newRepository = () => createRunRepository(new IDBFactory());

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sessions", () => {
  it("creates and reads a session, and never overwrites an existing one", async () => {
    const repository = newRepository();
    const header = makeHeader({ status: "recording" });
    await repository.createSession(header);
    expect(await repository.getSession(header.id)).toEqual(header);
    expect(await repository.getSession(testUuid(99))).toBeNull();

    await expect(repository.createSession({ ...header, title: "overwrite" })).rejects.toBeInstanceOf(RunStorageError);
    expect((await repository.getSession(header.id))?.title).toBeNull();
  });

  it("merges a patch without undefined values, keeps the id and never moves nextSeq backwards", async () => {
    const repository = newRepository();
    await repository.createSession(makeHeader({ nextSeq: 10, title: "Avant" }));
    const updated = await repository.updateSession(testUuid(1), { id: testUuid(2), title: undefined, note: "Après", nextSeq: 3 });
    expect(updated.id).toBe(testUuid(1));
    expect(updated.title).toBe("Avant");
    expect(updated.note).toBe("Après");
    expect(updated.nextSeq).toBe(10);
    expect(await repository.getSession(testUuid(2))).toBeNull();
    await expect(repository.updateSession(testUuid(3), { note: "x" })).rejects.toMatchObject({ code: "unknown" });
  });

  it("mutateSession reads and writes in one step, or does nothing", async () => {
    const repository = newRepository();
    await repository.createSession(makeHeader({ revision: 3, syncedRevision: 1 }));
    const result = await repository.mutateSession(testUuid(1), (current) => ({ syncedRevision: current.revision }));
    expect(result?.syncedRevision).toBe(3);
    const unchanged = await repository.mutateSession(testUuid(1), () => null);
    expect(unchanged?.syncedRevision).toBe(3);
    expect(await repository.mutateSession(testUuid(9), () => ({ title: "x" }))).toBeNull();
  });

  it("lists only the sessions of the requested owner, guest runs included, newest first", async () => {
    const repository = newRepository();
    await repository.createSession(makeHeader({ id: testUuid(1), ownerId: "user-a", createdAt: T0 }));
    await repository.createSession(makeHeader({ id: testUuid(2), ownerId: "user-a", createdAt: T0 + 10, status: "paused" }));
    await repository.createSession(makeHeader({ id: testUuid(3), ownerId: "user-b", createdAt: T0 + 20, status: "recording" }));
    await repository.createSession(makeHeader({ id: testUuid(4), ownerId: null, createdAt: T0 + 30, status: "acquiring" }));
    await repository.createSession(makeHeader({ id: testUuid(5), ownerId: null, createdAt: T0 + 40, status: "preparing" }));

    expect((await repository.listSessions("user-a")).map((header) => header.id)).toEqual([testUuid(2), testUuid(1)]);
    expect((await repository.listSessions("user-b")).map((header) => header.id)).toEqual([testUuid(3)]);
    expect((await repository.listSessions(null)).map((header) => header.id)).toEqual([testUuid(5), testUuid(4)]);
    expect((await repository.findUnfinished("user-a")).map((header) => header.id)).toEqual([testUuid(2)]);
    expect((await repository.findUnfinished(null)).map((header) => header.id)).toEqual([testUuid(4)]);
    expect(await repository.findUnfinished("user-c")).toEqual([]);
  });
});

describe("records", () => {
  it("appends records idempotently and returns them in seq order", async () => {
    const repository = newRepository();
    await repository.createSession(makeHeader({ status: "recording" }));
    await repository.appendRecords(testUuid(1), [fix(2), event(0, "start", T0), fix(1)]);
    await repository.appendRecords(testUuid(1), [fix(2), fix(3)]);

    const records = await repository.getRecords(testUuid(1));
    expect(records.map((record) => record.seq)).toEqual([0, 1, 2, 3]);
    expect(records[0]).toEqual(event(0, "start", T0));
    expect(records[1]).toEqual(fix(1));
    expect("sessionId" in records[1]).toBe(false);

    const header = await repository.getSession(testUuid(1));
    expect(header?.nextSeq).toBe(4);
    expect(header?.lastRecordAt).toBe(T0 + 3_000);
  });

  it("writes records and the header patch together", async () => {
    const repository = newRepository();
    await repository.createSession(makeHeader({ status: "recording", nextSeq: 0 }));
    await repository.appendRecords(testUuid(1), [event(0, "start", T0), event(1, "pause", T0 + 5)], { status: "paused", lastRecordAt: T0 + 9 });
    const header = await repository.getSession(testUuid(1));
    expect(header?.status).toBe("paused");
    expect(header?.lastRecordAt).toBe(T0 + 9);
    expect(header?.nextSeq).toBe(2);
  });

  it("writes nothing when the session is missing or a record is invalid", async () => {
    const repository = newRepository();
    await expect(repository.appendRecords(testUuid(1), [fix(0)])).rejects.toBeInstanceOf(RunStorageError);
    expect(await repository.getRecords(testUuid(1))).toEqual([]);

    await repository.createSession(makeHeader({ status: "recording" }));
    await expect(repository.appendRecords(testUuid(1), [fix(0), { ...fix(1), seq: 1.5 }], { status: "paused" })).rejects.toBeInstanceOf(
      RunStorageError,
    );
    expect(await repository.getRecords(testUuid(1))).toEqual([]);
    expect((await repository.getSession(testUuid(1)))?.status).toBe("recording");
  });

  it("keeps the header as it is when stored records are appended again (lastRecordAt never moves backwards)", async () => {
    const repository = newRepository();
    await repository.createSession(makeHeader({ status: "recording", nextSeq: 0, lastRecordAt: T0 }));
    const batch = Array.from({ length: 11 }, (_, seq) => fix(seq));
    await repository.appendRecords(testUuid(1), batch);
    const before = await repository.getSession(testUuid(1));
    expect(before).toMatchObject({ nextSeq: 11, lastRecordAt: T0 + 10_000 });

    // A retry of an earlier flush: nothing new is written, so nothing in the header changes
    await repository.appendRecords(testUuid(1), batch.slice(0, 4));
    expect(await repository.getSession(testUuid(1))).toEqual(before);
  });

  it("keeps the latest write time when buffered fixes are flushed after an event written at once", async () => {
    // Events are written immediately, observations every 5 s: the lap (seq 4) is stored before the fixes 1..3
    const repository = newRepository();
    await repository.createSession(makeHeader({ status: "recording", nextSeq: 0, lastRecordAt: T0 }));
    await repository.appendRecords(testUuid(1), [event(0, "start", T0)]);
    await repository.appendRecords(testUuid(1), [{ kind: "event", seq: 4, type: "lap", at: T0 + 4_500 }]);
    await repository.appendRecords(testUuid(1), [fix(1), fix(2), fix(3)]);
    expect(await repository.getSession(testUuid(1))).toMatchObject({ nextSeq: 5, lastRecordAt: T0 + 4_500 });

    // The latest time of a batch counts, not the time of its highest seq
    await repository.appendRecords(testUuid(1), [fix(6, T0 + 9_000), { kind: "event", seq: 7, type: "lap", at: T0 + 8_000 }]);
    expect(await repository.getSession(testUuid(1))).toMatchObject({ nextSeq: 8, lastRecordAt: T0 + 9_000 });
  });

  it("keeps the records of each session apart and deletes only one session", async () => {
    const repository = newRepository();
    await repository.createSession(makeHeader({ id: testUuid(1) }));
    await repository.createSession(makeHeader({ id: testUuid(2) }));
    await repository.appendRecords(testUuid(1), [fix(0), fix(1)]);
    await repository.appendRecords(testUuid(2), [fix(0), fix(1), fix(2)]);

    await repository.deleteSession(testUuid(1));
    expect(await repository.getSession(testUuid(1))).toBeNull();
    expect(await repository.getRecords(testUuid(1))).toEqual([]);
    expect((await repository.getRecords(testUuid(2))).map((record) => record.seq)).toEqual([0, 1, 2]);
    expect(await repository.getSession(testUuid(2))).not.toBeNull();
  });
});

describe("outbox and meta", () => {
  it("stores one op per kind and session, oldest first, and updates or removes it", async () => {
    const repository = newRepository();
    await repository.enqueue(op({ id: "ignored", createdAt: T0 + 5 }));
    await repository.enqueue(op({ kind: "delete", sessionId: testUuid(2), id: "x", createdAt: T0 }));
    await repository.enqueue(op({ revision: 2, createdAt: T0 + 5 }));

    const ops = await repository.listOutbox();
    expect(ops.map((item) => item.id)).toEqual([outboxId("delete", testUuid(2)), outboxId("upsert", testUuid(1))]);
    expect(ops[1].revision).toBe(2);

    await repository.updateOutbox(outboxId("upsert", testUuid(1)), { attempts: 2, lastError: "network", kind: "delete", sessionId: "other" });
    const [, updated] = await repository.listOutbox();
    expect(updated).toMatchObject({ attempts: 2, lastError: "network", kind: "upsert", sessionId: testUuid(1) });

    await repository.updateOutbox("upsert:missing", { attempts: 1 });
    await repository.removeOutbox(outboxId("delete", testUuid(2)));
    expect((await repository.listOutbox()).map((item) => item.id)).toEqual([outboxId("upsert", testUuid(1))]);
  });

  it("removes or updates an op only while it holds the expected revision, in one transaction", async () => {
    const repository = newRepository();
    const id = outboxId("upsert", testUuid(1));
    await repository.enqueue(op({ revision: 2 }));

    // Revision 3 was queued (by another tab) after revision 2 was sent: the answer for 2 changes nothing
    await repository.enqueue(op({ revision: 3 }));
    await repository.updateOutbox(id, { attempts: 5, lastError: "invalid" }, 2);
    await repository.removeOutbox(id, 2);
    expect(await repository.listOutbox()).toEqual([op({ id, revision: 3 })]);

    await repository.updateOutbox(id, { attempts: 1, lastError: "network" }, 3);
    expect((await repository.listOutbox())[0]).toMatchObject({ revision: 3, attempts: 1, lastError: "network" });
    await repository.removeOutbox(id, 3);
    expect(await repository.listOutbox()).toEqual([]);
    // A missing op is not an error
    await repository.removeOutbox(id, 3);
    await repository.updateOutbox(id, { attempts: 1 }, 3);
    expect(await repository.listOutbox()).toEqual([]);
  });

  it("does not remove a revision another connection queued between the read and the removal", async () => {
    const factory = new IDBFactory();
    const tab1 = createRunRepository(factory);
    const tab2 = createRunRepository(factory);
    const id = outboxId("upsert", testUuid(1));
    await tab1.enqueue(op({ revision: 2 }));
    const [sent] = await tab1.listOutbox();
    await tab2.enqueue(op({ revision: 3 }));
    await Promise.all([tab1.removeOutbox(id, sent.revision), tab2.enqueue(op({ revision: 4 }))]);
    expect((await tab1.listOutbox()).map((item) => item.revision)).toEqual([4]);
  });

  it("reads and writes meta values", async () => {
    const repository = newRepository();
    expect(await repository.getMeta("lastSync")).toBeNull();
    await repository.setMeta("lastSync", { at: T0 });
    expect(await repository.getMeta<{ at: number }>("lastSync")).toEqual({ at: T0 });
  });
});

describe("environment", () => {
  it("rejects with 'unavailable' when IndexedDB does not exist", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const repository = createRunRepository();
    await expect(repository.getSession(testUuid(1))).rejects.toMatchObject({ name: "RunStorageError", code: "unavailable" });
  });

  it("maps quota and security errors", () => {
    expect(toRunStorageError(new DOMException("full", "QuotaExceededError"), "put").code).toBe("quota");
    expect(toRunStorageError(new DOMException("no", "SecurityError"), "open").code).toBe("unavailable");
    expect(toRunStorageError(new Error("boom"), "open").code).toBe("unknown");
  });

  it("recovers after the connection is closed by a version change", async () => {
    const factory = new IDBFactory();
    const repository = createRunRepository(factory);
    await repository.createSession(makeHeader());
    // Another tab deleting the database closes our connection through versionchange
    await new Promise<void>((resolve, reject) => {
      const request = factory.deleteDatabase(RUN_DB_NAME);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    expect(await repository.getSession(testUuid(1))).toBeNull();
  });

  it("asks for persistent storage only when the browser supports it", async () => {
    const repository = newRepository();
    vi.stubGlobal("navigator", {});
    expect(await repository.requestPersistence()).toBe(false);

    const persist = vi.fn(async () => true);
    vi.stubGlobal("navigator", { storage: { persisted: async () => false, persist } });
    expect(await repository.requestPersistence()).toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);

    vi.stubGlobal("navigator", { storage: { persist: async () => Promise.reject(new Error("denied")) } });
    expect(await repository.requestPersistence()).toBe(false);
  });
});
