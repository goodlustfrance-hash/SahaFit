import { describe, expect, it, vi } from "vitest";

import { createWakeLock } from "./wake-lock";

import type { WakeLockEnvironment } from "./wake-lock";

function fakeEnvironment(options: { supported?: boolean; refuse?: string | null } = {}) {
  let visible = true;
  const visibilityListeners = new Set<() => void>();
  const gestureListeners = new Set<() => void>();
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
    onUserGesture(listener) {
      gestureListeners.add(listener);
      return () => gestureListeners.delete(listener);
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
    /** A touch or a key press anywhere in the page. */
    tap() {
      for (const listener of [...gestureListeners]) listener();
    },
    gestureListenerCount: () => gestureListeners.size,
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

  it("takes the lock back at once when the browser releases it on a visible page, and reads denied when it cannot", async () => {
    const fake = fakeEnvironment();
    const lock = createWakeLock(fake.environment);
    const states: string[] = [];
    lock.subscribe((state) => states.push(state));
    await lock.enable();
    // Released while visible (power saving, the system): requested again without waiting for a visibility change
    fake.sentinels[0].fire();
    await settle();
    expect(fake.request).toHaveBeenCalledTimes(2);
    expect(lock.state()).toBe("active");

    // Released and refused again: "active" straight to "denied" (the run tracker warns the runner on it)
    fake.state.refuse = "NotAllowedError";
    fake.sentinels[1].fire();
    await settle();
    expect(lock.state()).toBe("denied");
    expect(states).toEqual(["active", "denied"]);
  });

  it("asks again at the next touch after a refusal on a visible page, until it is held or disabled", async () => {
    const fake = fakeEnvironment({ refuse: "NotAllowedError" });
    const lock = createWakeLock(fake.environment);
    expect(await lock.enable()).toBe("denied");
    expect(fake.gestureListenerCount()).toBe(1);
    fake.tap();
    await settle();
    expect(fake.request).toHaveBeenCalledTimes(2);
    expect(lock.state()).toBe("denied");

    // Power saving switched off: the next touch gets it, and the touches are no longer followed
    fake.state.refuse = null;
    fake.tap();
    await settle();
    expect(lock.state()).toBe("active");
    expect(fake.gestureListenerCount()).toBe(0);

    const refused = fakeEnvironment({ refuse: "NotAllowedError" });
    const other = createWakeLock(refused.environment);
    await other.enable();
    await other.disable();
    expect(refused.gestureListenerCount()).toBe(0);
    refused.tap();
    await settle();
    expect(refused.request).toHaveBeenCalledTimes(1);
  });
});
