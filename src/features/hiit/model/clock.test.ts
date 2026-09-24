import { describe, expect, it } from "vitest";

import { activeElapsed, foldClock, isClockRunning, pauseClock, resumeClock, startClock } from "./clock";

const T0 = 1_700_000_000_000;

describe("active clock", () => {
  it("counts wall time while running, from timestamps only", () => {
    const clock = startClock(T0);
    expect(isClockRunning(clock)).toBe(true);
    expect(activeElapsed(clock, T0)).toBe(0);
    expect(activeElapsed(clock, T0 + 1234)).toBe(1234);
    // A tick that comes 3 minutes late (hidden page) still reads the exact time
    expect(activeElapsed(clock, T0 + 180_000)).toBe(180_000);
  });

  it("excludes pauses (fake wall clock)", () => {
    let clock = startClock(T0);
    clock = pauseClock(clock, T0 + 5_000);
    expect(isClockRunning(clock)).toBe(false);
    expect(activeElapsed(clock, T0 + 5_000)).toBe(5_000);
    // Paused: time does not move
    expect(activeElapsed(clock, T0 + 60_000)).toBe(5_000);
    clock = resumeClock(clock, T0 + 65_000);
    expect(activeElapsed(clock, T0 + 70_000)).toBe(10_000);
    clock = pauseClock(clock, T0 + 72_500);
    clock = resumeClock(clock, T0 + 100_000);
    expect(activeElapsed(clock, T0 + 101_000)).toBe(13_500);
  });

  it("ignores a second pause or a second resume", () => {
    const paused = pauseClock(startClock(T0), T0 + 1_000);
    expect(pauseClock(paused, T0 + 9_000)).toBe(paused);
    const running = resumeClock(paused, T0 + 2_000);
    expect(resumeClock(running, T0 + 5_000)).toBe(running);
    expect(activeElapsed(running, T0 + 5_000)).toBe(4_000);
  });

  it("never goes negative when the device clock is set back", () => {
    const clock = { accumulatedMs: 4_000, runningSince: T0 };
    expect(activeElapsed(clock, T0 - 60_000)).toBe(4_000);
    expect(pauseClock(clock, T0 - 60_000)).toEqual({ accumulatedMs: 4_000, runningSince: null });
  });

  it("folds the running time and re-anchors, so a set-back clock keeps running from there", () => {
    const clock = startClock(T0);
    const folded = foldClock(clock, T0 + 5_000);
    expect(folded).toEqual({ accumulatedMs: 5_000, runningSince: T0 + 5_000 });
    expect(activeElapsed(folded, T0 + 7_000)).toBe(7_000);
    // Set back by one hour: the time already counted is kept, and it runs again from the new anchor
    const repaired = foldClock(folded, T0 - 3_600_000);
    expect(activeElapsed(repaired, T0 - 3_600_000)).toBe(5_000);
    expect(activeElapsed(repaired, T0 - 3_599_000)).toBe(6_000);
    const paused = pauseClock(clock, T0 + 1_000);
    expect(foldClock(paused, T0 + 9_000)).toBe(paused);
  });

  it("never returns NaN or a negative value for invalid inputs", () => {
    expect(activeElapsed({ accumulatedMs: Number.NaN, runningSince: null }, T0)).toBe(0);
    expect(activeElapsed({ accumulatedMs: -50, runningSince: null }, T0)).toBe(0);
    expect(activeElapsed({ accumulatedMs: 1_000, runningSince: T0 }, Number.NaN)).toBe(1_000);
    expect(activeElapsed({ accumulatedMs: 1_000, runningSince: Number.NaN }, T0)).toBe(1_000);
    const clock = startClock(T0);
    expect(pauseClock(clock, Number.NaN)).toBe(clock);
    expect(startClock(Number.NaN)).toEqual({ accumulatedMs: 0, runningSince: null });
    const paused = pauseClock(clock, T0 + 10);
    expect(resumeClock(paused, Number.POSITIVE_INFINITY)).toBe(paused);
  });
});
