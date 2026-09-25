import { describe, expect, it } from "vitest";

import { dayStart, isoWeekLabel, mondayOf, toTime } from "./calendar";

describe("calendar", () => {
  it("finds Monday 00:00 local time, a Sunday belonging to the week before", () => {
    const wednesday = new Date(2026, 8, 23, 18, 30);
    expect(mondayOf(wednesday)).toEqual(new Date(2026, 8, 21));
    expect(mondayOf(new Date(2026, 8, 27, 23, 59))).toEqual(new Date(2026, 8, 21));
    expect(mondayOf(new Date(2026, 8, 21, 0, 0))).toEqual(new Date(2026, 8, 21));
    // Across a month and a year
    expect(mondayOf(new Date(2027, 0, 2))).toEqual(new Date(2026, 11, 28));
  });

  it("returns the local day start", () => {
    expect(dayStart(new Date(2026, 8, 23, 23, 59, 59))).toEqual(new Date(2026, 8, 23));
  });

  it("labels ISO weeks, including the weeks that straddle two years", () => {
    expect(isoWeekLabel(new Date(2026, 8, 23))).toBe("2026-W39");
    expect(isoWeekLabel(new Date(2026, 0, 1))).toBe("2026-W01"); // a Thursday
    expect(isoWeekLabel(new Date(2024, 11, 30))).toBe("2025-W01"); // Monday of the first week of 2025
    expect(isoWeekLabel(new Date(2027, 0, 1))).toBe("2026-W53"); // 2026 has 53 weeks
    expect(isoWeekLabel(new Date(2027, 0, 4))).toBe("2027-W01");
  });

  it("reads ISO strings and Dates, NaN for anything else", () => {
    const date = new Date(2026, 8, 23, 12);
    expect(toTime(date)).toBe(date.getTime());
    expect(toTime(date.toISOString())).toBe(date.getTime());
    expect(toTime(undefined)).toBeNaN();
    expect(toTime(null)).toBeNaN();
    expect(toTime("not a date")).toBeNaN();
  });
});
