import { describe, expect, it, vi } from "vitest";

import { createWakeLock } from "./wake-lock";

import type { WakeLockEnvironment } from "./wake-lock";

function fakeEnvironment(options: { supported?: boolean; refuse?: string | null } = {}) {
  let visible = true;
  const visibilityListeners = new Set<() => void>();
  const sentinels: Array<{ released: boolean; release: ReturnType<typeof vi.fn>; fire(): void }> = [];
  const state = { refuse: options.refuse ?? null };
  const request = vi.fn(async () => {
    if (state.refuse) throw Object.assign(new Error("refused"), { name: state.refuse });
    const listeners = new Set<() => void>();
    const sentinel = {
      released: false,
      release: vi.fn(async () => {
        sentinel.released = true;
      }),
      addEventListener: (_type: "release", listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: "release", listener: () => void) => listeners.delete(listener),
      fire() {
        sentinel.released = true;
        for (const listener of listeners) listener();
      },
    };
    sentinels.push(sentinel);
    return sentinel;
  });
  const environment: WakeLockEnvironment = {
    request: options.supported === false ? null : request,
    visible: () => visible,
    onVisibilityChange(listener) {
      visibilityListeners.add(listener);
      return () => visibilityListeners.delete(listener);
    },
  };
  return {
    environment: () => environment,
    request,
    sentinels,
    state,
    setVisible(next: boolean) {
      visible = next;
      for (const listener of [...visibilityListeners]) listener();
    },
    visibilityListenerCount: () => visibilityListeners.size,
  };
}

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

describe("wake lock", () => {
  it("is unsupported without the API", async () => {
    const fake = fakeEnvironment({ supported: false });
    const lock = createWakeLock(fake.environment);
    expect(lock.state()).toBe("unsupported");
    expect(await lock.enable()).toBe("unsupported");
  });

  it("is re-acquired when the page becomes visible after the browser released it", async () => {
    const fake = fakeEnvironment();
    const lock = createWakeLock(fake.environment);
    const states: string[] = [];
    lock.subscribe((state) => states.push(state));
    expect(await lock.enable()).toBe("active");
    fake.setVisible(false);
    fake.sentinels[0].fire();
    expect(lock.state()).toBe("inactive");
    fake.setVisible(true);
    await settle();
    expect(fake.request).toHaveBeenCalledTimes(2);
    expect(lock.state()).toBe("active");
    expect(states).toEqual(["active", "inactive", "active"]);
  });

  it("reports a refusal while visible as denied, and releases on disable", async () => {
    const refused = fakeEnvironment({ refuse: "NotAllowedError" });
    expect(await createWakeLock(refused.environment).enable()).toBe("denied");

    const fake = fakeEnvironment();
    const lock = createWakeLock(fake.environment);
    await lock.enable();
    await lock.disable();
    expect(fake.sentinels[0].release).toHaveBeenCalled();
    expect(lock.state()).toBe("inactive");
    expect(fake.visibilityListenerCount()).toBe(0);
    // Not wanted any more: becoming visible does not request it again
    fake.setVisible(true);
    await settle();
    expect(fake.request).toHaveBeenCalledTimes(1);
  });
});
