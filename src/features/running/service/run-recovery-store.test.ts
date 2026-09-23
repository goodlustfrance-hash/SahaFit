import { afterEach, describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";

import { createFakeClock, createFakeLocks, createRunner, createTrackerEnv, runConfig, USER } from "./test-utils/fake-services";
import { partitionUnfinished } from "./run-session-lock";

import type { RunSessionHeader } from "../model/types";
import type { TrackerEnv } from "./test-utils/fake-services";

// The singletons of the page the store reads (tab B in these tests)
const page: { env: TrackerEnv | null; locks: ReturnType<typeof createFakeLocks> | null } = { env: null, locks: null };

vi.mock("./run-storage", () => ({ getRunRepository: () => page.env?.repository }));
vi.mock("./run-session-lock", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getRunSessionLocks: () => page.locks,
}));
vi.mock("./run-tracker", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getRunTracker: () => page.env?.tracker,
}));

const envs: TrackerEnv[] = [];
afterEach(() => {
  for (const env of envs.splice(0)) env.tracker.dispose();
});

const header = (id: string, createdAt: number) => ({ id, createdAt }) as RunSessionHeader;

describe("partitionUnfinished", () => {
  it("separates the runs another tab holds from those this page may resume, without the live run, newest first", () => {
    const headers = [header("a", 1), header("b", 3), header("c", 2), header("live", 4), header("b", 3)];
    const result = partitionUnfinished(headers, new Set(["a", "live"]), "live");
    expect(result.unfinished.map((item) => item.id)).toEqual(["b", "c"]);
    expect(result.heldElsewhere.map((item) => item.id)).toEqual(["a"]);
  });
});

describe("recovery store: a run recording in another tab or window", () => {
  it("is reported in heldElsewhere (not offered for recovery), and disappears once that tab finished it", async () => {
    const { useRunRecoveryStore } = await import("./run-recovery-store");
    const factory = new IDBFactory();
    const clock = createFakeClock();
    const locks = createFakeLocks();
    const tabA = createTrackerEnv({ factory, clock, locks });
    envs.push(tabA);
    await tabA.tracker.prepare(runConfig(), USER);
    await tabA.tracker.start();
    await createRunner(clock, tabA.location).move(10, 3);
    await tabA.tracker.flush();
    const runA = tabA.tracker.getSnapshot().sessionId;

    const tabB = createTrackerEnv({ factory, clock, locks });
    envs.push(tabB);
    page.env = tabB;
    page.locks = locks;
    await useRunRecoveryStore.getState().refresh(USER);
    let state = useRunRecoveryStore.getState();
    expect(state).toMatchObject({ checked: true, storageError: false, ownerId: USER });
    expect(state.unfinished).toEqual([]);
    expect(state.heldElsewhere.map((item) => item.id)).toEqual([runA]);
    // Another account never sees it
    await useRunRecoveryStore.getState().refresh("user-b");
    expect(useRunRecoveryStore.getState().heldElsewhere).toEqual([]);

    await tabA.tracker.finish();
    await useRunRecoveryStore.getState().refresh(USER);
    state = useRunRecoveryStore.getState();
    expect(state.heldElsewhere).toEqual([]);
    expect(state.unfinished).toEqual([]);
  });

  it("offers an interrupted run for recovery once no tab holds it, and never lists the page's own live run", async () => {
    const { useRunRecoveryStore } = await import("./run-recovery-store");
    const factory = new IDBFactory();
    const clock = createFakeClock();
    const locks = createFakeLocks();
    const crashed = createTrackerEnv({ factory, clock, locks });
    envs.push(crashed);
    await crashed.tracker.prepare(runConfig(), USER);
    await crashed.tracker.start();
    await crashed.tracker.flush();
    const oldRun = crashed.tracker.getSnapshot().sessionId;
    crashed.tracker.dispose();

    const tab = createTrackerEnv({ factory, clock, locks });
    envs.push(tab);
    page.env = tab;
    page.locks = locks;
    await useRunRecoveryStore.getState().refresh(USER);
    expect(useRunRecoveryStore.getState().unfinished.map((item) => item.id)).toEqual([oldRun]);
    expect(useRunRecoveryStore.getState().heldElsewhere).toEqual([]);

    await tab.tracker.restore(oldRun as string);
    await useRunRecoveryStore.getState().refresh(USER);
    expect(useRunRecoveryStore.getState().unfinished).toEqual([]);
    expect(useRunRecoveryStore.getState().heldElsewhere).toEqual([]);
    await tab.tracker.finish();
  });
});
