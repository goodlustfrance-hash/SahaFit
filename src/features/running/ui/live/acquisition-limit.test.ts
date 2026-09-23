import { describe, expect, it } from "vitest";

import { acquisitionMinutesLeft, wholeMinutes } from "./acquisition-limit";

describe("time left before the GPS preparation stops by itself", () => {
  const now = 1_000_000;

  it("counts whole minutes, rounded up", () => {
    expect(acquisitionMinutesLeft(now + 10 * 60_000, now)).toBe(10);
    expect(acquisitionMinutesLeft(now + 4 * 60_000 + 1, now)).toBe(5);
    expect(acquisitionMinutesLeft(now + 30_000, now)).toBe(1);
  });

  it("never shows 0 min while the GPS is still on (timer late, clock skew)", () => {
    expect(acquisitionMinutesLeft(now, now)).toBe(1);
    expect(acquisitionMinutesLeft(now - 5_000, now)).toBe(1);
  });

  it("knows no limit without an end time", () => {
    expect(acquisitionMinutesLeft(null, now)).toBeNull();
    expect(acquisitionMinutesLeft(undefined, now)).toBeNull();
    expect(acquisitionMinutesLeft(Number.NaN, now)).toBeNull();
  });

  it("expresses the limits of the tracker in minutes", () => {
    expect(wholeMinutes(10 * 60_000)).toBe(10);
    expect(wholeMinutes(2 * 60_000)).toBe(2);
    expect(wholeMinutes(10_000)).toBe(1);
  });
});
