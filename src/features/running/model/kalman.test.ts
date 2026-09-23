import { describe, expect, it } from "vitest";

import { createGaussian } from "./test-utils/synthetic-track";
import { createKalmanFilter } from "./kalman";

const options = { accelerationNoise: 1.5, defaultAccuracyM: 30 };

describe("constant-velocity Kalman filter", () => {
  it("starts exactly on the first measurement with zero velocity", () => {
    const filter = createKalmanFilter(options);
    expect(filter.estimate()).toBeNull();
    expect(filter.reset(12, -4, 1000, 5)).toEqual({ x: 12, y: -4, vx: 0, vy: 0 });
    // update() on an empty filter behaves like reset()
    expect(createKalmanFilter(options).update(3, 4, 0, null)).toEqual({ x: 3, y: 4, vx: 0, vy: 0 });
  });

  it("converges to the velocity of a clean constant-speed track", () => {
    const filter = createKalmanFilter(options);
    filter.reset(0, 0, 0, 5);
    let estimate = filter.estimate();
    for (let second = 1; second <= 60; second++) estimate = filter.update(3 * second, 0, second * 1000, 5);
    expect(estimate?.vx).toBeCloseTo(3, 3);
    expect(estimate?.vy).toBeCloseTo(0, 6);
    expect(estimate?.x).toBeCloseTo(180, 2);
  });

  it("reduces independent noise on a still position", () => {
    const gaussian = createGaussian(42);
    const filter = createKalmanFilter(options);
    filter.reset(gaussian() * 3, gaussian() * 3, 0, 5);
    let rawSquares = 0;
    let smoothSquares = 0;
    for (let second = 1; second <= 600; second++) {
      const x = gaussian() * 3;
      const y = gaussian() * 3;
      const estimate = filter.update(x, y, second * 1000, 5);
      if (second > 30) {
        rawSquares += x * x + y * y;
        smoothSquares += estimate.x * estimate.x + estimate.y * estimate.y;
      }
    }
    expect(smoothSquares).toBeLessThan(rawSquares * 0.6);
  });

  it("treats dt <= 0 as a correction only and ignores non finite input", () => {
    const filter = createKalmanFilter(options);
    filter.reset(0, 0, 1000, 5);
    const corrected = filter.update(10, 0, 1000, 5);
    expect(corrected.x).toBeGreaterThan(0);
    expect(corrected.x).toBeLessThan(10);
    const before = filter.estimate();
    expect(filter.update(Number.NaN, 0, 2000, 5)).toEqual(before);
    expect(filter.update(0, 0, Number.POSITIVE_INFINITY, 5)).toEqual(before);
  });

  it("stays finite with an accuracy of 0 and after a long silence", () => {
    const filter = createKalmanFilter(options);
    filter.reset(0, 0, 0, 0);
    const a = filter.update(0, 0, 0, 0);
    const b = filter.update(5, 5, 3_600_000, 0);
    for (const value of [a.x, a.y, a.vx, a.vy, b.x, b.y, b.vx, b.vy]) expect(Number.isFinite(value)).toBe(true);
  });

  it("re-centres its plane without changing the represented position", () => {
    const filter = createKalmanFilter(options);
    filter.reset(0, 0, 0, 5);
    filter.update(3, 1, 1000, 5);
    const before = filter.estimate();
    filter.shiftOrigin(before?.x ?? 0, before?.y ?? 0, 1);
    const after = filter.estimate();
    expect(after?.x).toBeCloseTo(0, 12);
    expect(after?.y).toBeCloseTo(0, 12);
    expect(after?.vx).toBeCloseTo(before?.vx ?? 0, 12);
  });
});
