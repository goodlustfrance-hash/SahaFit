import { describe, expect, it } from "vitest";

import { createTimeline } from "./timeline";

describe("timeline", () => {
  it("computes the active time around closed and open pauses", () => {
    const timeline = createTimeline();
    expect(timeline.activeAt(5_000)).toBe(0);
    timeline.start(1_000);
    timeline.openPause(11_000, "manual");
    timeline.closePause(21_000);
    timeline.openPause(31_000, "auto");
    expect(timeline.activeAt(500)).toBe(0);
    expect(timeline.activeAt(11_000)).toBe(10_000);
    expect(timeline.activeAt(15_000)).toBe(10_000);
    expect(timeline.activeAt(26_000)).toBe(15_000);
    // Open pause: the active time stops at its beginning
    expect(timeline.activeAt(60_000, 60_000)).toBe(20_000);
    expect(timeline.pausedMs(60_000)).toBe(10_000 + 29_000);
    timeline.closePause(41_000);
    timeline.finish(51_000);
    expect(timeline.activeAt(99_000)).toBe(30_000);
    expect(timeline.pausedMs(99_000)).toBe(20_000);
  });

  it("clamps an event that goes backwards and carries the correction over", () => {
    const timeline = createTimeline();
    expect(timeline.eventTime(10_000)).toBe(10_000);
    expect(timeline.eventTime(4_000)).toBe(10_000);
    expect(timeline.clockAdjustments()).toBe(1);
    // The clock was set back by 6 s: later events keep their spacing
    expect(timeline.eventTime(5_000)).toBe(11_000);
    expect(timeline.corrected(4_500)).toBe(10_500);
    expect(timeline.eventTime(Number.NaN)).toBe(11_000);
    expect(timeline.clockAdjustments()).toBe(1);
  });

  it("turns an automatic pause into a manual one and never closes a pause before it began", () => {
    const timeline = createTimeline();
    timeline.start(0);
    timeline.openPause(10_000, "auto");
    timeline.makePauseManual();
    expect(timeline.currentPause()?.kind).toBe("manual");
    timeline.closePause(5_000);
    expect(timeline.pauses()[0]).toEqual({ from: 10_000, to: 10_000, kind: "manual" });
    expect(timeline.currentPause()).toBeNull();
  });
});
