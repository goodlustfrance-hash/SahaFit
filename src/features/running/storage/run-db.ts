/**
 * IndexedDB database of the running module (no library).
 *
 * "sahafit-running" v1:
 * - sessions  keyPath "id"               indexes ownerId, status   RunSessionHeader
 * - records   keyPath ["sessionId","seq"] index sessionId           RunRecord + sessionId (append-only log)
 * - outbox    keyPath "id" (`${kind}:${sessionId}`)                 OutboxOp
 * - meta      keyPath "key"                                         { key, value }
 *
 * The run log is the source of truth: it is written in small transactions while recording, so the
 * transactions that write are "strict" (flushed to disk before `complete`) where the browser supports it.
 */

export const RUN_DB_NAME = "sahafit-running";
export const RUN_DB_VERSION = 1;

export const RUN_STORE = {
  sessions: "sessions",
  records: "records",
  outbox: "outbox",
  meta: "meta",
} as const;

export const RUN_INDEX = {
  sessionsByOwner: "ownerId",
  sessionsByStatus: "status",
  recordsBySession: "sessionId",
} as const;

export type RunStorageErrorCode = "unavailable" | "quota" | "blocked" | "unknown";

export class RunStorageError extends Error {
  readonly code: RunStorageErrorCode;

  constructor(code: RunStorageErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "RunStorageError";
    this.code = code;
  }
}

const errorName = (error: unknown): string | null => {
  if (error && typeof error === "object" && "name" in error && typeof error.name === "string") return error.name;
  return null;
};

/** Maps an IndexedDB / DOMException error to a RunStorageError (the original error is kept as `cause`). */
export function toRunStorageError(error: unknown, context: string): RunStorageError {
  if (error instanceof RunStorageError) return error;
  const name = errorName(error);
  switch (name) {
    case "QuotaExceededError":
      return new RunStorageError("quota", `${context}: storage quota exceeded`, { cause: error });
    // Private browsing modes and disabled storage report one of these when opening the database
    case "SecurityError":
    case "InvalidAccessError":
    case "NotAllowedError":
      return new RunStorageError("unavailable", `${context}: IndexedDB is not available`, { cause: error });
    default:
      return new RunStorageError("unknown", `${context}: ${name ?? "unknown error"}`, { cause: error });
  }
}

function upgrade(db: IDBDatabase, oldVersion: number) {
  if (oldVersion < 1) {
    const sessions = db.createObjectStore(RUN_STORE.sessions, { keyPath: "id" });
    sessions.createIndex(RUN_INDEX.sessionsByOwner, "ownerId", { unique: false });
    sessions.createIndex(RUN_INDEX.sessionsByStatus, "status", { unique: false });
    const records = db.createObjectStore(RUN_STORE.records, { keyPath: ["sessionId", "seq"] });
    records.createIndex(RUN_INDEX.recordsBySession, "sessionId", { unique: false });
    db.createObjectStore(RUN_STORE.outbox, { keyPath: "id" });
    db.createObjectStore(RUN_STORE.meta, { keyPath: "key" });
  }
}

/** Resolves the factory to use: the injected one, else the global `indexedDB` when it exists. */
export function resolveIdbFactory(factory?: IDBFactory): IDBFactory {
  if (factory) return factory;
  if (typeof indexedDB !== "undefined" && indexedDB) return indexedDB;
  throw new RunStorageError("unavailable", "IndexedDB is not available");
}

/**
 * Opens (and creates or upgrades) the database. A connection closes itself on `versionchange` so that
 * another tab can upgrade; `blocked` is reported as a RunStorageError("blocked") and a later call retries.
 */
export function openRunDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(RUN_DB_NAME, RUN_DB_VERSION);
    } catch (error) {
      reject(toRunStorageError(error, "open"));
      return;
    }
    let settled = false;
    request.onupgradeneeded = (event) => {
      try {
        upgrade(request.result, event.oldVersion);
      } catch (error) {
        settled = true;
        reject(toRunStorageError(error, "upgrade"));
        request.transaction?.abort();
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (settled) {
        // Opened after we gave up (blocked): do not leak the connection
        db.close();
        return;
      }
      settled = true;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => {
      if (settled) return;
      settled = true;
      reject(toRunStorageError(request.error, "open"));
    };
    request.onblocked = () => {
      if (settled) return;
      settled = true;
      reject(new RunStorageError("blocked", "open: the database is in use by another tab being upgraded"));
    };
  });
}
