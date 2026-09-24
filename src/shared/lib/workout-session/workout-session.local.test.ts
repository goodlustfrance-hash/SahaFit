import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { capWorkoutSessions, workoutSessionLocal } from "./workout-session.local";

import type { WorkoutSession, WorkoutSessionStatus } from "./types/workout-session";

const STORAGE_KEY = "workoutSessions";

/** In-memory Storage; `quota` (characters of one value) makes setItem throw like a full browser storage. */
function createFakeStorage(quota = Infinity) {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (value.length > quota) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      values.set(key, String(value));
    },
    removeItem: (key: string) => values.delete(key),
  };
}

const session = (id: string, status: WorkoutSessionStatus): WorkoutSession => ({
  id,
  userId: "local",
  status,
  startedAt: "2026-09-24T10:00:00.000Z",
  exercises: [],
  muscles: [],
});

const ids = (sessions: WorkoutSession[]) => sessions.map((s) => s.id);

let storage: ReturnType<typeof createFakeStorage>;

beforeEach(() => {
  storage = createFakeStorage();
  vi.stubGlobal("localStorage", storage);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("capWorkoutSessions", () => {
  it("keeps everything under the cap", () => {
    const sessions = [session("a", "synced"), session("b", "completed")];
    expect(capWorkoutSessions(sessions, 10)).toEqual(sessions);
  });

  it("drops the oldest synced sessions only, and just enough of them", () => {
    const sessions = [session("s1", "synced"), session("c1", "completed"), session("s2", "synced"), session("s3", "synced")];
    expect(ids(capWorkoutSessions(sessions, 2))).toEqual(["c1", "s3"]);
  });

  it("never drops an unsynced session, even beyond the cap", () => {
    const sessions = [session("c1", "completed"), session("a1", "active"), session("c2", "completed"), session("s1", "synced")];
    expect(ids(capWorkoutSessions(sessions, 2))).toEqual(["c1", "a1", "c2"]);
  });
});

describe("workoutSessionLocal", () => {
  it("keeps more than 10 unsynced sessions (offline or guest saves are the only copy)", () => {
    for (let i = 1; i <= 12; i++) expect(workoutSessionLocal.add(session(`c${i}`, "completed"))).toBe(true);
    expect(workoutSessionLocal.getAll()).toHaveLength(12);
    expect(workoutSessionLocal.getAll()[0].id).toBe("c1");
  });

  it("drops synced sessions beyond the cap, oldest first", () => {
    for (let i = 1; i <= 10; i++) workoutSessionLocal.add(session(`s${i}`, "synced"));
    workoutSessionLocal.add(session("c1", "completed"));
    workoutSessionLocal.add(session("c2", "completed"));
    expect(ids(workoutSessionLocal.getAll())).toEqual(["s3", "s4", "s5", "s6", "s7", "s8", "s9", "s10", "c1", "c2"]);
  });

  it("keeps the builder flow working: add, update, markSynced, purgeSynced, remove", () => {
    workoutSessionLocal.add(session("a1", "active"));
    workoutSessionLocal.setCurrent("a1");
    expect(workoutSessionLocal.getActive()?.id).toBe("a1");
    expect(workoutSessionLocal.getCurrent()).toBe("a1");

    workoutSessionLocal.update("a1", { status: "completed", endedAt: "2026-09-24T11:00:00.000Z" });
    expect(workoutSessionLocal.getById("a1")).toMatchObject({ status: "completed", endedAt: "2026-09-24T11:00:00.000Z" });

    workoutSessionLocal.markSynced("a1", "server-1");
    expect(workoutSessionLocal.getById("a1")).toMatchObject({ status: "synced", serverId: "server-1" });

    workoutSessionLocal.add(session("c1", "completed"));
    workoutSessionLocal.purgeSynced();
    expect(ids(workoutSessionLocal.getAll())).toEqual(["c1"]);

    workoutSessionLocal.remove("c1");
    expect(workoutSessionLocal.getAll()).toEqual([]);
  });

  it.each([
    ["broken JSON", "[{"],
    ["null", "null"],
    ["an object", "{\"id\":\"x\"}"],
    ["a number", "42"],
  ])("reads %s as an empty history instead of crashing", (_label, raw) => {
    storage.values.set(STORAGE_KEY, raw);
    expect(workoutSessionLocal.getAll()).toEqual([]);
    expect(workoutSessionLocal.getActive()).toBeUndefined();
  });

  it("ignores unusable entries and keeps the valid ones", () => {
    storage.values.set(STORAGE_KEY, JSON.stringify([null, 3, { id: 1 }, { id: "no-exercises", startedAt: "x" }, session("ok", "completed")]));
    expect(ids(workoutSessionLocal.getAll())).toEqual(["ok"]);
  });

  it("returns an empty history when localStorage itself throws", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new DOMException("denied", "SecurityError");
      },
      setItem: () => {
        throw new DOMException("denied", "SecurityError");
      },
    });
    expect(workoutSessionLocal.getAll()).toEqual([]);
    expect(workoutSessionLocal.getCurrent()).toBeNull();
    expect(() => workoutSessionLocal.setCurrent("x")).not.toThrow();
    expect(workoutSessionLocal.add(session("c1", "completed"))).toBe(false);
  });

  it("on quota errors retries without the synced sessions, which the server already has", () => {
    workoutSessionLocal.add(session("s1", "synced"));
    workoutSessionLocal.add(session("s2", "synced"));
    const withSynced = storage.values.get(STORAGE_KEY) as string;

    // A quota just big enough for the stored list: adding one more session only fits once the synced ones are gone
    const fakeWithQuota = createFakeStorage(withSynced.length);
    fakeWithQuota.values.set(STORAGE_KEY, withSynced);
    vi.stubGlobal("localStorage", fakeWithQuota);

    expect(workoutSessionLocal.add(session("c1", "completed"))).toBe(true);
    expect(ids(workoutSessionLocal.getAll())).toEqual(["c1"]);
  });

  it("when still full, drops the oldest completed sessions rather than refusing a new workout (never the active one)", () => {
    workoutSessionLocal.add(session("c1", "completed"));
    workoutSessionLocal.add(session("a1", "active"));
    workoutSessionLocal.add(session("c2", "completed"));
    const three = storage.values.get(STORAGE_KEY) as string;
    // Room for three sessions only, none of them synced (a guest): the fourth pushes the oldest completed one out
    const full = createFakeStorage(three.length);
    full.values.set(STORAGE_KEY, three);
    vi.stubGlobal("localStorage", full);
    expect(workoutSessionLocal.add(session("c3", "completed"))).toBe(true);
    expect(ids(workoutSessionLocal.getAll())).toEqual(["a1", "c2", "c3"]);
  });

  it("marks a session synced only when it did not change while it was uploaded", () => {
    workoutSessionLocal.add(session("c1", "completed"));
    workoutSessionLocal.add(session("c2", "completed"));
    const [sent1, sent2] = workoutSessionLocal.getAll();
    // A feeling given on c2 while both uploads run
    workoutSessionLocal.update("c2", { rating: 4 });
    workoutSessionLocal.markSynced("c1", "server-1", sent1);
    workoutSessionLocal.markSynced("c2", "server-2", sent2);
    expect(workoutSessionLocal.getById("c1")).toMatchObject({ status: "synced", serverId: "server-1" });
    expect(workoutSessionLocal.getById("c2")).toMatchObject({ status: "completed", serverId: "server-2", rating: 4 });
    workoutSessionLocal.purgeSynced();
    expect(ids(workoutSessionLocal.getAll())).toEqual(["c2"]);
  });

  it("reports a failed save instead of throwing when even the unsynced sessions do not fit", () => {
    vi.stubGlobal("localStorage", createFakeStorage(10));
    expect(workoutSessionLocal.add(session("c1", "completed"))).toBe(false);
    expect(() => workoutSessionLocal.update("c1", { duration: 1 })).not.toThrow();
  });
});
