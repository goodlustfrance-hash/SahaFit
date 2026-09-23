import { describe, expect, it } from "vitest";

import { formatAccuracy, formatCount, formatKmShort, formatNumber, formatStepLength, formatTargetDistance, formatTargetTime } from "./format-ui";

const NBSP = String.fromCharCode(0xa0);

describe("format-ui", () => {
  it("formats with the separators of the locale and Latin digits", () => {
    expect(formatNumber(21.1, "fr", 1)).toBe("21,1");
    expect(formatNumber(21.1, "en", 1)).toBe("21.1");
    const arabicIndicDigits = new RegExp(`[${String.fromCharCode(0x660)}-${String.fromCharCode(0x669)}]`);
    expect(formatNumber(1234, "ar")).not.toMatch(arabicIndicDigits);
    expect(formatNumber(1234, "ar").replace(/[^0-9]/g, "")).toBe("1234");
    expect(formatKmShort(42_195, "fr")).toBe(`42,2${NBSP}km`);
    expect(formatKmShort(5_000, "en")).toBe(`5${NBSP}km`);
    expect(formatTargetDistance(400, "fr")).toBe(`400${NBSP}m`);
    expect(formatTargetDistance(1_200, "fr")).toBe(`1,2${NBSP}km`);
    expect(formatTargetTime(45)).toBe(`45${NBSP}s`);
    expect(formatTargetTime(90)).toBe("1:30");
    expect(formatAccuracy(7.6, "fr")).toBe(`±8${NBSP}m`);
    expect(formatStepLength(0.781, "fr")).toBe(`0,78${NBSP}m`);
    expect(formatCount(12_345.4, "en")).toBe("12,345");
  });

  it("shows a dash for anything that cannot be shown", () => {
    for (const value of [null, undefined, Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(formatNumber(value, "fr")).toBe("—");
      expect(formatAccuracy(value, "fr")).toBe("—");
      expect(formatCount(value, "fr")).toBe("—");
      expect(formatStepLength(value, "fr")).toBe("—");
    }
    expect(formatKmShort(Number.NaN, "fr")).toBe("—");
    expect(formatTargetTime(-5)).toBe("—");
  });
});
