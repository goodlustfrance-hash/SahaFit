import { describe, expect, it, vi } from "vitest";

import { createSyncQueue } from "./sync-queue";

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("createSyncQueue", () => {
  it("never runs two syncs together: requests during a sync give one more pass after it", async () => {
    const queue = createSyncQueue();
    let release: () => void = () => undefined;
    const first = vi.fn(() => new Promise<void>((resolve) => (release = resolve)));
    const second = vi.fn(async () => undefined);
    const third = vi.fn(async () => undefined);

    queue.request(first);
    queue.request(second);
    queue.request(third);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    expect(third).not.toHaveBeenCalled();

    release();
    await flush();
    // One more pass, with the latest callback
    expect(second).not.toHaveBeenCalled();
    expect(third).toHaveBeenCalledTimes(1);

    queue.request(second);
    await flush();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("keeps working after a sync that throws or rejects", async () => {
    const queue = createSyncQueue();
    const next = vi.fn();
    queue.request(() => {
      throw new Error("boom");
    });
    await flush();
    queue.request(() => Promise.reject(new Error("offline")));
    await flush();
    queue.request(next);
    await flush();
    expect(next).toHaveBeenCalledTimes(1);
  });
});
