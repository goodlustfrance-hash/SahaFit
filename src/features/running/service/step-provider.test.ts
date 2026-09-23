import { describe, expect, it, vi } from "vitest";

import { createMotionStepProvider } from "./step-provider";

import type { MotionEnvironment } from "./step-provider";

function fakeMotion(options: { requestPermission?: () => Promise<string> } = {}) {
  const target = new EventTarget();
  const clock = { now: 1_000_000 };
  const environment: MotionEnvironment = {
    target,
    deviceMotionEvent: options.requestPermission ? { requestPermission: options.requestPermission } : {},
    now: () => clock.now,
    timeOrigin: null,
  };
  const emit = (acceleration: { x: number | null; y: number | null; z: number | null } | null) => {
    const event = Object.assign(new Event("devicemotion"), { accelerationIncludingGravity: acceleration });
    target.dispatchEvent(event);
  };
  return { environment: () => environment, clock, emit, target };
}

describe("motion step provider", () => {
  it("needs no permission outside iOS and asks for it on iOS", async () => {
    const plain = fakeMotion();
    const provider = createMotionStepProvider(plain.environment);
    expect(provider.support()).toEqual({ supported: true, needsPermission: false });
    expect(await provider.requestPermission()).toBe("granted");

    const ios = fakeMotion({ requestPermission: vi.fn(async () => "denied") });
    const iosProvider = createMotionStepProvider(ios.environment);
    expect(iosProvider.support()).toEqual({ supported: true, needsPermission: true });
    expect(await iosProvider.requestPermission()).toBe("denied");

    const outsideGesture = fakeMotion({ requestPermission: vi.fn(async () => Promise.reject(new Error("gesture"))) });
    expect(await createMotionStepProvider(outsideGesture.environment).requestPermission()).toBe("denied");
  });

  it("has no data until a finite acceleration arrives, and forgets the listener on stop", () => {
    const motion = fakeMotion();
    const provider = createMotionStepProvider(motion.environment);
    provider.start(() => undefined);
    motion.emit(null);
    motion.emit({ x: null, y: null, z: null });
    expect(provider.hasData()).toBe(false);
    expect(provider.lastDataAt()).toBeNull();
    motion.emit({ x: 0.1, y: 9.8, z: 0.2 });
    expect(provider.hasData()).toBe(true);
    expect(provider.lastDataAt()).toBe(1_000_000);
    provider.stop();
    motion.clock.now += 5_000;
    motion.emit({ x: 0.1, y: 9.8, z: 0.2 });
    expect(provider.lastDataAt()).toBe(1_000_000);
  });

  it("counts a regular rhythm from the accelerometer and restarts from 0 at each start", () => {
    const motion = fakeMotion();
    const provider = createMotionStepProvider(motion.environment);
    const totals: number[] = [];
    provider.start((total) => totals.push(total));
    // 50 Hz, 2 steps per second: a vertical bounce of ±3 m/s² on top of gravity, for 20 s
    for (let i = 0; i < 1_000; i++) {
      motion.clock.now += 20;
      const bounce = 3 * Math.sin(2 * Math.PI * 2 * (i / 50));
      motion.emit({ x: 0, y: 9.81 + bounce, z: 0 });
    }
    const counted = totals.at(-1) ?? 0;
    expect(counted).toBeGreaterThanOrEqual(36);
    expect(counted).toBeLessThanOrEqual(40);
    expect(provider.cadenceSpm(motion.clock.now)).toBeCloseTo(120, -1);

    const again: number[] = [];
    provider.start((total) => again.push(total));
    expect(provider.hasData()).toBe(false);
    expect(again).toEqual([]);
  });
});
