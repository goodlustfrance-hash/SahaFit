import { describe, expect, it } from "vitest";

import { liveTimes } from "./live-clock";

const START = Date.UTC(2026, 8, 23, 7, 0, 0);

describe("liveTimes", () => {
  it("advances elapsed and active time like the wall clock while recording", () => {
    const summary = { status: "recording" as const, startedAt: START, elapsedMs: 60_000, activeMs: 50_000 };
    expect(liveTimes(summary, START + 62_500)).toEqual({ elapsedMs: 62_500, activeMs: 52_500 });
  });

  it("advances only the elapsed time while paused", () => {
    const summary = { status: "paused" as const, startedAt: START, elapsedMs: 60_000, activeMs: 50_000 };
    expect(liveTimes(summary, START + 65_000)).toEqual({ elapsedMs: 65_000, activeMs: 50_000 });
  });

  it("never goes back before the summary (clock read before the summary was computed)", () => {
    const summary = { status: "recording" as const, startedAt: START, elapsedMs: 60_000, activeMs: 50_000 };
    expect(liveTimes(summary, START + 59_000)).toEqual({ elapsedMs: 60_000, activeMs: 50_000 });
  });

  it("does not move a finished or not started run", () => {
    expect(liveTimes({ status: "finished", startedAt: START, elapsedMs: 1_000, activeMs: 900 }, START + 99_000)).toEqual({
      elapsedMs: 1_000,
      activeMs: 900,
    });
    expect(liveTimes({ status: "preparing", startedAt: null, elapsedMs: 0, activeMs: 0 }, START)).toEqual({ elapsedMs: 0, activeMs: 0 });
  });

  it("never returns NaN or negative values", () => {
    const times = liveTimes({ status: "recording", startedAt: START, elapsedMs: Number.NaN, activeMs: -5 }, Number.NaN);
    expect(times).toEqual({ elapsedMs: 0, activeMs: 0 });
  });
});
