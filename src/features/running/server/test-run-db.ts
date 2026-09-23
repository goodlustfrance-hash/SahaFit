import { Prisma } from "@prisma/client";

import type { RunSessionsDb } from "./run-sessions.server";

/**
 * In-memory stand-in for the part of Prisma used by run-sessions.server.ts (tests only). It implements the
 * filters, unique constraints, foreign keys, `increment`, `DbNull` and transaction rollback that the code relies on.
 */

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;

interface FakeState {
  sessions: Row[];
  events: Row[];
  chunks: Row[];
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !(value instanceof Date) && !Array.isArray(value);

const comparable = (value: unknown) => (value instanceof Date ? value.getTime() : value);

function matchValue(actual: unknown, expected: unknown): boolean {
  if (isPlainObject(expected)) {
    const a = comparable(actual) as number;
    for (const [operator, operand] of Object.entries(expected)) {
      const b = comparable(operand) as number;
      if (operator === "gte" && !(a >= b)) return false;
      if (operator === "gt" && !(a > b)) return false;
      if (operator === "lte" && !(a <= b)) return false;
      if (operator === "lt" && !(a < b)) return false;
      if (operator === "in" && !(operand as unknown[]).includes(actual)) return false;
      if (operator === "equals" && comparable(actual) !== b) return false;
    }
    return true;
  }
  return comparable(actual ?? null) === comparable(expected ?? null);
}

const uniqueViolation = () => new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "test" });
const foreignKeyViolation = () => new Prisma.PrismaClientKnownRequestError("Foreign key constraint failed", { code: "P2003", clientVersion: "test" });

export interface FakeRunDb {
  db: RunSessionsDb;
  state: FakeState;
  /** Runs once at the start of the next transaction, as a write committed by another request just before it. */
  beforeNextTransaction(hook: () => void): void;
  transactionCount(): number;
}

export function createFakeRunDb(now: () => Date = () => new Date(0)): FakeRunDb {
  let state: FakeState = { sessions: [], events: [], chunks: [] };
  let nextId = 1;
  let pendingHook: (() => void) | null = null;
  let transactions = 0;

  const sessionById = (id: unknown) => state.sessions.find((row) => row.id === id);

  const matches = (row: Row, where: Where | undefined): boolean => {
    if (!where) return true;
    return Object.entries(where).every(([key, expected]) => {
      if (key === "session") {
        const session = sessionById(row.sessionId);
        return Boolean(session) && matches(session as Row, expected as Where);
      }
      return matchValue(row[key], expected);
    });
  };

  const applyData = (row: Row, data: Row) => {
    for (const [key, value] of Object.entries(data)) {
      if (isPlainObject(value) && "increment" in value) row[key] = (row[key] as number) + (value.increment as number);
      else if (value === Prisma.DbNull || value === Prisma.JsonNull) row[key] = null;
      else row[key] = structuredClone(value);
    }
    return row;
  };

  const pick = (row: Row, select: Record<string, boolean> | undefined): Row => {
    if (!select) return structuredClone(row);
    const picked: Row = {};
    for (const [key, wanted] of Object.entries(select)) if (wanted) picked[key] = structuredClone(row[key]);
    return picked;
  };

  const sortRows = (rows: Row[], orderBy: unknown): Row[] => {
    const orders = (Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : []) as Array<Record<string, "asc" | "desc">>;
    return [...rows].sort((a, b) => {
      for (const order of orders) {
        const [[key, direction]] = Object.entries(order);
        const left = comparable(a[key]) as number;
        const right = comparable(b[key]) as number;
        if (left !== right) return (left < right ? -1 : 1) * (direction === "desc" ? -1 : 1);
      }
      return 0;
    });
  };

  const table = (name: keyof FakeState, unique: (row: Row) => string, parent: boolean) => ({
    async findUnique(args: { where: Where; select?: Record<string, boolean> }) {
      const row = state[name].find((candidate) => matches(candidate, args.where));
      return row ? pick(row, args.select) : null;
    },
    async findFirst(args: { where?: Where; select?: Record<string, boolean> }) {
      const row = state[name].find((candidate) => matches(candidate, args.where));
      return row ? pick(row, args.select) : null;
    },
    async findMany(args: { where?: Where; orderBy?: unknown; take?: number; select?: Record<string, boolean> } = {}) {
      const rows = sortRows(
        state[name].filter((candidate) => matches(candidate, args.where)),
        args.orderBy,
      );
      return rows.slice(0, args.take ?? rows.length).map((row) => pick(row, args.select));
    },
    async create(args: { data: Row }) {
      const row = applyData(parent ? { createdAt: now(), updatedAt: now() } : { id: `row-${nextId++}` }, args.data);
      if (!parent && !sessionById(row.sessionId)) throw foreignKeyViolation();
      if (state[name].some((candidate) => unique(candidate) === unique(row))) throw uniqueViolation();
      state[name].push(row);
      return structuredClone(row);
    },
    async createMany(args: { data: Row[] }) {
      for (const data of args.data) await this.create({ data });
      return { count: args.data.length };
    },
    async updateMany(args: { where: Where; data: Row }) {
      const rows = state[name].filter((candidate) => matches(candidate, args.where));
      for (const row of rows) applyData(row, { ...args.data, ...(parent ? { updatedAt: now() } : {}) });
      return { count: rows.length };
    },
    async deleteMany(args: { where?: Where } = {}) {
      const before = state[name].length;
      state[name] = state[name].filter((candidate) => !matches(candidate, args.where));
      return { count: before - state[name].length };
    },
  });

  const client = {
    runSession: table("sessions", (row) => String(row.id), true),
    runSessionEvent: table("events", (row) => `${row.sessionId}:${row.seq}`, false),
    runTrackChunk: table("chunks", (row) => `${row.sessionId}:${row.chunkIndex}`, false),
    async $transaction<T>(body: (tx: unknown) => Promise<T>): Promise<T> {
      transactions++;
      if (pendingHook) {
        const hook = pendingHook;
        pendingHook = null;
        hook();
      }
      const snapshot = structuredClone(state);
      try {
        return await body(client);
      } catch (error) {
        state = snapshot;
        throw error;
      }
    },
  };

  return {
    db: client as unknown as RunSessionsDb,
    get state() {
      return state;
    },
    beforeNextTransaction(hook) {
      pendingHook = hook;
    },
    transactionCount: () => transactions,
  };
}
