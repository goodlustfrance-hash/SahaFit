import { describe, expect, it } from "vitest";

import { NO_VALUE, formatClock, formatCountdown } from "./format";

const INVALID = [null, undefined, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1, -0.001];

describe("formatCountdown", () => {
  it("rounds up to the second, so it never shows 0 while time is left", () => {
    expect(formatCountdown(19_200)).toBe("0:20");
    expect(formatCountdown(20_000)).toBe("0:20");
    expect(formatCountdown(19_000)).toBe("0:19");
    expect(formatCountdown(999)).toBe("0:01");
    expect(formatCountdown(1)).toBe("0:01");
    expect(formatCountdown(0)).toBe("0:00");
    expect(formatCountdown(59_001)).toBe("1:00");
    expect(formatCountdown(60_000)).toBe("1:00");
    expect(formatCountdown(600_000)).toBe("10:00");
  });

  it("absorbs floating point noise on a whole second", () => {
    expect(formatCountdown(20_000.000000004)).toBe("0:20");
  });

  it("uses h:mm:ss from one hour", () => {
    expect(formatCountdown(3_599_001)).toBe("1:00:00");
    expect(formatCountdown(3_723_000)).toBe("1:02:03");
  });

  it("shows a dash for a value that cannot be shown", () => {
    for (const value of INVALID) expect(formatCountdown(value)).toBe(NO_VALUE);
  });
});

describe("formatClock", () => {
  it("truncates to the second like a stopwatch", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(999)).toBe("0:00");
    expect(formatClock(59_999)).toBe("0:59");
    expect(formatClock(60_000)).toBe("1:00");
    expect(formatClock(240_000)).toBe("4:00");
    expect(formatClock(750_000)).toBe("12:30");
    expect(formatClock(3_599_999)).toBe("59:59");
  });

  it("uses h:mm:ss from one hour", () => {
    expect(formatClock(3_600_000)).toBe("1:00:00");
    expect(formatClock(3_723_400)).toBe("1:02:03");
    expect(formatClock(36_000_000)).toBe("10:00:00");
  });

  it("shows a dash for a value that cannot be shown", () => {
    expect(NO_VALUE).toBe("—");
    for (const value of INVALID) expect(formatClock(value)).toBe(NO_VALUE);
  });
});
