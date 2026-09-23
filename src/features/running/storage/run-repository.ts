import { openRunDb, resolveIdbFactory, RUN_INDEX, RUN_STORE, RunStorageError, toRunStorageError } from "./run-db";

import type { RunRecord, RunSessionHeader, RunStatus } from "../model/types";

export { RunStorageError } from "./run-db";
export type { RunStorageErrorCode } from "./run-db";

/** A pending server operation. One per (kind, session): a newer revision replaces the older one. */
export interface OutboxOp {
  /** `${kind}:${sessionId}` (see outboxId). */
  id: string;
  kind: "upsert" | "delete";
  sessionId: string;
  /** Account the operation belongs to: it is only ever sent while this account is signed in. */
  ownerId: string;
  revision: number;
  attempts: number;
  nextAttemptAt: number;
  lastError: string | null;
  createdAt: number;
}

export interface RunRepository {
  /** Adds a new session. Rejects if a session with the same id exists (never overwrites a run). */
  createSession(header: RunSessionHeader): Promise<void>;
  /**
   * Writes records and the header patch in ONE transaction: either everything is stored or nothing.
   * Records are idempotent (key [sessionId, seq]). `nextSeq` never moves backwards and becomes at least
   * max(seq) + 1. Unless the patch sets it, `lastRecordAt` becomes the latest write time of the batch but never
   * moves backwards (a flush of buffered observations after an event written at once, or a replay of stored
   * records, must not rewind the interruption marker), as the engine's lastRecordAt.
   */
  appendRecords(sessionId: string, records: RunRecord[], patch?: Partial<RunSessionHeader>): Promise<void>;
  getSession(id: string): Promise<RunSessionHeader | null>;
  /** Merges the patch (undefined values ignored, id kept, nextSeq never decreases). Rejects if the session is missing. */
  updateSession(id: string, patch: Partial<RunSessionHeader>): Promise<RunSessionHeader>;
  /**
   * Atomic read-modify-write: `change` receives the stored header and returns a patch (or null for no change),
   * inside the same transaction. Resolves with the stored header, or null when the session does not exist.
   */
  mutateSession(id: string, change: (current: RunSessionHeader) => Partial<RunSessionHeader> | null): Promise<RunSessionHeader | null>;
  /** Sessions of that owner only (null = guest runs), newest first. */
  listSessions(ownerId: string | null): Promise<RunSessionHeader[]>;
  /** Sessions of that owner whose status is acquiring, recording, paused or finishing. */
  findUnfinished(ownerId: string | null): Promise<RunSessionHeader[]>;
  /** Records in seq order. */
  getRecords(sessionId: string): Promise<RunRecord[]>;
  /** Deletes the header and every record of the session (the outbox is left to the sync client). */
  deleteSession(id: string): Promise<void>;
  /** Stores the op under outboxId(kind, sessionId), replacing a previous op for the same session and kind. */
  enqueue(op: OutboxOp): Promise<void>;
  /** Oldest first. */
  listOutbox(): Promise<OutboxOp[]>;
  /**
   * Removes the op. With `expectedRevision`, the check and the delete run in ONE transaction and the op is only
   * removed while it still holds that revision (a newer revision queued meanwhile, by this tab or another, stays).
   */
  removeOutbox(id: string, expectedRevision?: number): Promise<void>;
  /**
   * No-op when the op no longer exists; id, kind and sessionId cannot be changed. With `expectedRevision`, the
   * patch is only applied (in the same transaction as the check) while the op still holds that revision.
   */
  updateOutbox(id: string, patch: Partial<OutboxOp>, expectedRevision?: number): Promise<void>;
  getMeta<T>(key: string): Promise<T | null>;
  setMeta<T>(key: string, value: T): Promise<void>;
  /** Asks the browser not to evict our storage (navigator.storage.persist). False when unsupported or refused. */
  requestPersistence(): Promise<boolean>;
}

export const UNFINISHED_STATUSES: readonly RunStatus[] = ["acquiring", "recording", "paused", "finishing"];

export function outboxId(kind: OutboxOp["kind"], sessionId: string): string {
  return `${kind}:${sessionId}`;
}

type StoredRecord = RunRecord & { sessionId: string };

interface MetaRow {
  key: string;
  value: unknown;
}

interface TxControl<T> {
  result(value: T): void;
  fail(error: RunStorageError): void;
}

type TxBody<T> = (tx: IDBTransaction, control: TxControl<T>) => void;

const RECORD_KINDS = new Set<RunRecord["kind"]>(["event", "fix", "steps"]);

const isValidKey = (value: unknown): value is string => typeof value === "string" && value.length > 0;

/** Time at which the app wrote the record (wall clock), used for lastRecordAt. */
const recordWrittenAt = (record: RunRecord): number => (record.kind === "fix" ? record.receivedAt : record.at);

/** Copies the defined values of the patch; the id can never change. */
function mergeHeader(current: RunSessionHeader, patch: Partial<RunSessionHeader> | undefined): RunSessionHeader {
  const next: RunSessionHeader = { ...current };
  if (patch) {
    for (const [key, value] of Object.entries(patch) as Array<[keyof RunSessionHeader, unknown]>) {
      if (value !== undefined) (next as unknown as Record<string, unknown>)[key] = value;
    }
  }
  next.id = current.id;
  next.nextSeq = Math.max(current.nextSeq, Number.isFinite(next.nextSeq) ? next.nextSeq : current.nextSeq);
  return next;
}

function assertRecords(records: RunRecord[]) {
  for (const record of records) {
    if (!record || !RECORD_KINDS.has(record.kind) || !Number.isSafeInteger(record.seq) || record.seq < 0) {
      throw new RunStorageError("unknown", "appendRecords: invalid record (seq must be a non-negative integer)");
    }
  }
}

const bySeq = (a: RunRecord, b: RunRecord) => a.seq - b.seq;
const newestFirst = (a: RunSessionHeader, b: RunSessionHeader) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const oldestFirst = (a: OutboxOp, b: OutboxOp) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function stripSessionId(stored: StoredRecord): RunRecord {
  const { sessionId: _sessionId, ...record } = stored;
  return record as RunRecord;
}

/**
 * IndexedDB repository of the running module. `factory` is injectable for tests (fake-indexeddb); by default
 * the global `indexedDB` is used, and its absence rejects every call with RunStorageError("unavailable").
 */
export function createRunRepository(factory?: IDBFactory): RunRepository {
  let dbPromise: Promise<IDBDatabase> | null = null;

  const getDb = (): Promise<IDBDatabase> => {
    if (!dbPromise) {
      const opening = (async () => openRunDb(resolveIdbFactory(factory)))();
      dbPromise = opening;
      opening.then(
        (db) => {
          // The connection can be closed by a version change or by the browser (storage cleared): reopen next time
          const forget = () => {
            if (dbPromise === opening) dbPromise = null;
          };
          db.addEventListener("close", forget);
          db.addEventListener("versionchange", forget);
        },
        () => {
          if (dbPromise === opening) dbPromise = null;
        },
      );
    }
    return dbPromise;
  };

  const openTransaction = async (storeNames: string[], mode: IDBTransactionMode): Promise<IDBTransaction> => {
    const options: IDBTransactionOptions | undefined = mode === "readwrite" ? { durability: "strict" } : undefined;
    const db = await getDb();
    try {
      return db.transaction(storeNames, mode, options);
    } catch (error) {
      if (errorIsClosedConnection(error)) {
        // Closed under us: one fresh connection, then give up
        dbPromise = null;
        const fresh = await getDb();
        try {
          return fresh.transaction(storeNames, mode, options);
        } catch (retryError) {
          throw toRunStorageError(retryError, "transaction");
        }
      }
      throw toRunStorageError(error, "transaction");
    }
  };

  const transact = async <T>(storeNames: string[], mode: IDBTransactionMode, body: TxBody<T>): Promise<T> => {
    const tx = await openTransaction(storeNames, mode);
    return new Promise<T>((resolve, reject) => {
      let value: T | undefined;
      let failure: RunStorageError | null = null;
      tx.oncomplete = () => (failure ? reject(failure) : resolve(value as T));
      tx.onabort = () => reject(failure ?? toRunStorageError(tx.error, "transaction aborted"));
      const control: TxControl<T> = {
        result: (result) => {
          value = result;
        },
        fail: (error) => {
          failure = error;
          try {
            tx.abort();
          } catch {
            reject(error);
          }
        },
      };
      try {
        body(tx, control);
      } catch (error) {
        control.fail(toRunStorageError(error, "transaction"));
      }
    });
  };

  const readSession = (tx: IDBTransaction, id: string, onRead: (header: RunSessionHeader | undefined) => void) => {
    const request = tx.objectStore(RUN_STORE.sessions).get(id);
    request.onsuccess = () => onRead(request.result as RunSessionHeader | undefined);
  };

  const listByOwner = (ownerId: string | null) =>
    transact<RunSessionHeader[]>([RUN_STORE.sessions], "readonly", (tx, control) => {
      const store = tx.objectStore(RUN_STORE.sessions);
      // null is not a valid IndexedDB key: guest sessions are absent from the ownerId index, so scan for them
      const request = ownerId === null ? store.getAll() : store.index(RUN_INDEX.sessionsByOwner).getAll(ownerId);
      request.onsuccess = () => {
        const headers = (request.result as RunSessionHeader[]).filter((header) => header.ownerId === ownerId);
        control.result(headers.sort(newestFirst));
      };
    });

  return {
    async createSession(header) {
      if (!header || !isValidKey(header.id)) throw new RunStorageError("unknown", "createSession: invalid session id");
      await transact<void>([RUN_STORE.sessions], "readwrite", (tx) => {
        tx.objectStore(RUN_STORE.sessions).add(header);
      });
    },

    async appendRecords(sessionId, records, patch) {
      assertRecords(records);
      await transact<void>([RUN_STORE.sessions, RUN_STORE.records], "readwrite", (tx, control) => {
        readSession(tx, sessionId, (current) => {
          if (!current) {
            control.fail(new RunStorageError("unknown", "appendRecords: session not found"));
            return;
          }
          const recordStore = tx.objectStore(RUN_STORE.records);
          let maxSeq = -1;
          // Latest write time of the batch, not the time of its highest seq: an event written at once can have a
          // higher seq and a later time than the buffered observations flushed after it
          let latestWrittenAt = Number.NEGATIVE_INFINITY;
          for (const record of records) {
            recordStore.put({ ...record, sessionId } satisfies StoredRecord);
            maxSeq = Math.max(maxSeq, record.seq);
            const writtenAt = recordWrittenAt(record);
            if (Number.isFinite(writtenAt)) latestWrittenAt = Math.max(latestWrittenAt, writtenAt);
          }
          const next = mergeHeader(current, patch);
          if (maxSeq >= 0) next.nextSeq = Math.max(next.nextSeq, maxSeq + 1);
          if (patch?.lastRecordAt === undefined && Number.isFinite(latestWrittenAt)) {
            next.lastRecordAt = Number.isFinite(current.lastRecordAt) ? Math.max(current.lastRecordAt, latestWrittenAt) : latestWrittenAt;
          }
          tx.objectStore(RUN_STORE.sessions).put(next);
        });
      });
    },

    getSession(id) {
      return transact<RunSessionHeader | null>([RUN_STORE.sessions], "readonly", (tx, control) => {
        readSession(tx, id, (header) => control.result(header ?? null));
      });
    },

    async updateSession(id, patch) {
      const updated = await transact<RunSessionHeader>([RUN_STORE.sessions], "readwrite", (tx, control) => {
        readSession(tx, id, (current) => {
          if (!current) {
            control.fail(new RunStorageError("unknown", "updateSession: session not found"));
            return;
          }
          const next = mergeHeader(current, patch);
          tx.objectStore(RUN_STORE.sessions).put(next);
          control.result(next);
        });
      });
      return updated;
    },

    mutateSession(id, change) {
      return transact<RunSessionHeader | null>([RUN_STORE.sessions], "readwrite", (tx, control) => {
        readSession(tx, id, (current) => {
          if (!current) {
            control.result(null);
            return;
          }
          const patch = change(current);
          if (!patch) {
            control.result(current);
            return;
          }
          const next = mergeHeader(current, patch);
          tx.objectStore(RUN_STORE.sessions).put(next);
          control.result(next);
        });
      });
    },

    listSessions(ownerId) {
      return listByOwner(ownerId);
    },

    async findUnfinished(ownerId) {
      const headers = await listByOwner(ownerId);
      return headers.filter((header) => UNFINISHED_STATUSES.includes(header.status));
    },

    getRecords(sessionId) {
      return transact<RunRecord[]>([RUN_STORE.records], "readonly", (tx, control) => {
        const request = tx.objectStore(RUN_STORE.records).index(RUN_INDEX.recordsBySession).getAll(sessionId);
        request.onsuccess = () => control.result((request.result as StoredRecord[]).map(stripSessionId).sort(bySeq));
      });
    },

    async deleteSession(id) {
      await transact<void>([RUN_STORE.sessions, RUN_STORE.records], "readwrite", (tx) => {
        tx.objectStore(RUN_STORE.sessions).delete(id);
        const records = tx.objectStore(RUN_STORE.records);
        const cursorRequest = records.index(RUN_INDEX.recordsBySession).openKeyCursor(id);
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          records.delete(cursor.primaryKey);
          cursor.continue();
        };
      });
    },

    async enqueue(op) {
      if (!op || (op.kind !== "upsert" && op.kind !== "delete") || !isValidKey(op.sessionId)) {
        throw new RunStorageError("unknown", "enqueue: invalid outbox operation");
      }
      await transact<void>([RUN_STORE.outbox], "readwrite", (tx) => {
        tx.objectStore(RUN_STORE.outbox).put({ ...op, id: outboxId(op.kind, op.sessionId) });
      });
    },

    listOutbox() {
      return transact<OutboxOp[]>([RUN_STORE.outbox], "readonly", (tx, control) => {
        const request = tx.objectStore(RUN_STORE.outbox).getAll();
        request.onsuccess = () => control.result((request.result as OutboxOp[]).sort(oldestFirst));
      });
    },

    async removeOutbox(id, expectedRevision) {
      await transact<void>([RUN_STORE.outbox], "readwrite", (tx) => {
        const store = tx.objectStore(RUN_STORE.outbox);
        if (expectedRevision === undefined) {
          store.delete(id);
          return;
        }
        const request = store.get(id);
        request.onsuccess = () => {
          const current = request.result as OutboxOp | undefined;
          if (current && current.revision === expectedRevision) store.delete(id);
        };
      });
    },

    async updateOutbox(id, patch, expectedRevision) {
      await transact<void>([RUN_STORE.outbox], "readwrite", (tx) => {
        const store = tx.objectStore(RUN_STORE.outbox);
        const request = store.get(id);
        request.onsuccess = () => {
          const current = request.result as OutboxOp | undefined;
          if (!current) return;
          if (expectedRevision !== undefined && current.revision !== expectedRevision) return;
          const next: OutboxOp = { ...current };
          for (const [key, value] of Object.entries(patch)) {
            if (value !== undefined) (next as unknown as Record<string, unknown>)[key] = value;
          }
          next.id = current.id;
          next.kind = current.kind;
          next.sessionId = current.sessionId;
          store.put(next);
        };
      });
    },

    getMeta<T>(key: string) {
      return transact<T | null>([RUN_STORE.meta], "readonly", (tx, control) => {
        const request = tx.objectStore(RUN_STORE.meta).get(key);
        request.onsuccess = () => {
          const row = request.result as MetaRow | undefined;
          control.result(row ? ((row.value ?? null) as T | null) : null);
        };
      });
    },

    async setMeta<T>(key: string, value: T) {
      await transact<void>([RUN_STORE.meta], "readwrite", (tx) => {
        tx.objectStore(RUN_STORE.meta).put({ key, value } satisfies MetaRow);
      });
    },

    async requestPersistence() {
      const storage = typeof navigator === "undefined" ? undefined : navigator.storage;
      if (!storage || typeof storage.persist !== "function") return false;
      try {
        if (typeof storage.persisted === "function" && (await storage.persisted())) return true;
        return await storage.persist();
      } catch {
        return false;
      }
    },
  };
}

function errorIsClosedConnection(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "name" in error && error.name === "InvalidStateError");
}
