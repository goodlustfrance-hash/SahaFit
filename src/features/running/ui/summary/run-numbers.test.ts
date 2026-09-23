import { describe, expect, it } from "vitest";

import { formatCount, formatMeters, formatRatioPercent, parseKilometres } from "./run-numbers";

describe("run number formats", () => {
  it("never shows NaN, Infinity or negative values", () => {
    for (const value of [null, undefined, Number.NaN, Infinity, -1]) {
      expect(formatCount(value, "fr")).toBe("—");
      expect(formatRatioPercent(value, "fr")).toBe("—");
      expect(formatMeters(value, "fr")).toBe("—");
    }
  });

  it("rounds a coverage down so that it never looks complete when it is not", () => {
    expect(formatRatioPercent(0.996, "en")).toBe("99%");
    expect(formatRatioPercent(1, "en")).toBe("100%");
    expect(formatRatioPercent(1.2, "en")).toBe("100%");
    expect(formatRatioPercent(0.5, "ar")).toMatch(/50/);
  });

  it("uses Latin digits in Arabic", () => {
    expect(formatCount(1234, "ar")).toMatch(/1.?234/);
  });
});

describe("parseKilometres", () => {
  it("accepts a comma or a dot", () => {
    expect(parseKilometres("5,2")).toBe(5.2);
    expect(parseKilometres(" 10.25 ")).toBe(10.25);
    expect(parseKilometres("7")).toBe(7);
    expect(parseKilometres(".5")).toBe(0.5);
  });

  it("rejects anything else", () => {
    for (const text of ["", "abc", "-3", "0", "1e3", "5,2,1", "Infinity", "NaN"]) expect(parseKilometres(text)).toBeNull();
  });
});
