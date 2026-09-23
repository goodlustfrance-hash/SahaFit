import { describe, expect, it } from "vitest";

import { createWallClock, SETBACK_SPACING_MS } from "./wall-clock";

describe("wall clock", () => {
  it("shifts every later record by the same offset after a set-back, for events and fixes alike", () => {
    const clock = createWallClock();
    expect(clock.stamp(10_000, "event")).toEqual({ t: 10_000, setBack: false });
    expect(clock.stamp(11_200, "fix")).toEqual({ t: 11_200, setBack: false });
    // The clock goes back 1 h: the next fix is placed one GPS interval after the latest record
    const HOUR = 3_600_000;
    expect(clock.stamp(12_200 - HOUR, "fix")).toEqual({ t: 11_200 + SETBACK_SPACING_MS, setBack: true });
    expect(clock.offset()).toBe(HOUR);
    // Later records (events, fixes, other times of the same clock) keep their spacing
    expect(clock.stamp(20_000 - HOUR, "event")?.t).toBe(20_000);
    expect(clock.stamp(21_200 - HOUR, "fix")?.t).toBe(21_200);
    expect(clock.corrected(15_000 - HOUR)).toBe(15_000);
    expect(clock.adjustments()).toBe(1);
  });

  it("tolerates a fix delivered shortly before the previous event, never an event before the previous event", () => {
    const clock = createWallClock();
    clock.stamp(10_200, "fix");
    // An event stamped 200 ms before the reception of the previous fix is ordinary
    expect(clock.stamp(10_000, "event")).toEqual({ t: 10_000, setBack: false });
    expect(clock.adjustments()).toBe(0);
    // An event before the previous event is always a set-back
    expect(clock.stamp(9_000, "event")).toEqual({ t: 10_000, setBack: true });
    expect(clock.adjustments()).toBe(1);
    expect(clock.stamp(12_000, "event")?.t).toBe(13_000);
  });

  it("does not detect set-backs from notes (step samples dated in the past) and ignores non finite times", () => {
    const clock = createWallClock();
    clock.stamp(50_000, "event");
    clock.note(10_000);
    expect(clock.adjustments()).toBe(0);
    expect(clock.latest()).toBe(50_000);
    expect(clock.stamp(Number.NaN, "event")).toBeNull();
    expect(clock.lastEventAt()).toBe(50_000);
  });
});
