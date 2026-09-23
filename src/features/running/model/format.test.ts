import { describe, expect, it } from "vitest";

import {
  NO_VALUE,
  distanceParts,
  formatDistance,
  formatDuration,
  formatKcal,
  formatPace,
  formatSpeedKmh,
  kcalParts,
  speedKmhParts,
} from "./format";

// Values and units are joined with a no-break space
const nbsp = (text: string) => text.replace(/ /g, "\u00a0");
const INVALID = [null, undefined, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1, -0.001];

describe("formatDistance", () => {
  it("shows metres below 1 km and kilometres with two decimals above", () => {
    expect(formatDistance(850, "fr")).toBe(nbsp("850 m"));
    expect(formatDistance(5230, "fr")).toBe(nbsp("5,23 km"));
    expect(formatDistance(5230, "en")).toBe(nbsp("5.23 km"));
    expect(formatDistance(0, "fr")).toBe(nbsp("0 m"));
  });

  it("truncates so that a distance not yet covered is never shown", () => {
    expect(formatDistance(4995, "fr")).toBe(nbsp("4,99 km"));
    expect(formatDistance(999.9, "fr")).toBe(nbsp("999 m"));
    expect(formatDistance(1000, "fr")).toBe(nbsp("1,00 km"));
    expect(formatDistance(850.7, "en")).toBe(nbsp("850 m"));
    // A floating point sum that stands for 5 km
    expect(formatDistance(4999.9999999999, "en")).toBe(nbsp("5.00 km"));
  });

  it("uses the separators of the locale and Latin digits in Arabic", () => {
    // French grouping is a (narrow) no-break space depending on the ICU version
    expect(formatDistance(12_345_670, "fr")).toMatch(/^12[\u00a0\u202f]345,67\u00a0km$/);
    expect(formatDistance(12_345_670, "en")).toBe(nbsp("12,345.67 km"));
    expect(formatDistance(5230, "ar")).toBe(nbsp("5.23 km"));
    expect(formatDistance(5230, "ru")).toBe(nbsp("5,23 km"));
    expect(formatDistance(5230, "zh-CN")).toBe(nbsp("5.23 km"));
    expect(formatDistance(5230, "ar")).toMatch(/^[0-9.]+\u00a0km$/);
  });

  it("returns parts for the live screen", () => {
    expect(distanceParts(5230, "pt")).toEqual({ value: "5,23", unit: "km" });
    expect(distanceParts(12, "es")).toEqual({ value: "12", unit: "m" });
    expect(distanceParts(Number.NaN, "es")).toBeNull();
  });

  it("falls back to English on a malformed locale instead of throwing", () => {
    expect(formatDistance(5230, "not a locale!")).toBe(nbsp("5.23 km"));
  });

  it("returns — for invalid values", () => {
    for (const value of INVALID) expect(formatDistance(value, "fr")).toBe(NO_VALUE);
  });
});

describe("formatDuration", () => {
  it("formats minutes and hours", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(754_000)).toBe("12:34");
    expect(formatDuration(3_723_000)).toBe("1:02:03");
    expect(formatDuration(36_000_000)).toBe("10:00:00");
  });

  it("truncates to the second like a stopwatch", () => {
    expect(formatDuration(59_999)).toBe("0:59");
    expect(formatDuration(3_599_999)).toBe("59:59");
  });

  it("returns — for invalid values", () => {
    for (const value of INVALID) expect(formatDuration(value)).toBe(NO_VALUE);
  });
});

describe("formatPace", () => {
  it("formats min:s per km", () => {
    expect(formatPace(300)).toBe("5:00");
    expect(formatPace(307)).toBe("5:07");
    expect(formatPace(3600)).toBe("60:00");
  });

  it("rounds on the total seconds (5:59.6 is 6:00, never 5:60)", () => {
    expect(formatPace(359.6)).toBe("6:00");
    expect(formatPace(359.4)).toBe("5:59");
    expect(formatPace(299.5)).toBe("5:00");
  });

  it("returns — for zero, negative and non finite paces", () => {
    expect(formatPace(0)).toBe(NO_VALUE);
    for (const value of INVALID) expect(formatPace(value)).toBe(NO_VALUE);
  });
});

describe("formatSpeedKmh and formatKcal", () => {
  it("formats km/h with one decimal", () => {
    expect(formatSpeedKmh(10 / 3, "fr")).toBe(nbsp("12,0 km/h"));
    expect(formatSpeedKmh(2.5, "en")).toBe(nbsp("9.0 km/h"));
    expect(formatSpeedKmh(0, "en")).toBe(nbsp("0.0 km/h"));
    expect(speedKmhParts(3, "de")).toEqual({ value: "10,8", unit: "km/h" });
  });

  it("formats whole kilocalories", () => {
    expect(formatKcal(349.6, "fr")).toBe(nbsp("350 kcal"));
    expect(formatKcal(1234.4, "en")).toBe(nbsp("1,234 kcal"));
    expect(formatKcal(0, "en")).toBe(nbsp("0 kcal"));
    expect(kcalParts(12.2, "ar")).toEqual({ value: "12", unit: "kcal" });
  });

  it("returns — for invalid values", () => {
    for (const value of INVALID) {
      expect(formatSpeedKmh(value, "fr")).toBe(NO_VALUE);
      expect(formatKcal(value, "fr")).toBe(NO_VALUE);
    }
  });
});
