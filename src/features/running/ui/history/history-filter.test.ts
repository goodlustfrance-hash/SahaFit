import { describe, expect, it } from "vitest";

import { filterRuns, matchesType, periodBounds } from "./history-filter";

import type { RunMode } from "../../model/types";

// Local time on purpose: periods follow the calendar of the device
const now = new Date(2026, 8, 23, 12, 0, 0); // Wednesday 23 September 2026

describe("periodBounds", () => {
  it("starts the week on Monday at 00:00 and lasts 7 calendar days", () => {
    const week = periodBounds("week", now)!;
    expect(new Date(week.from)).toEqual(new Date(2026, 8, 21, 0, 0, 0));
    expect(new Date(week.to)).toEqual(new Date(2026, 8, 28, 0, 0, 0));
  });

  it("puts a Sunday in the week that started the Monday before", () => {
    const sunday = new Date(2026, 8, 27, 22, 0, 0);
    expect(new Date(periodBounds("week", sunday)!.from)).toEqual(new Date(2026, 8, 21));
  });

  it("covers the calendar month and year", () => {
    expect(periodBounds("month", now)).toEqual({ from: new Date(2026, 8, 1).getTime(), to: new Date(2026, 9, 1).getTime() });
    expect(periodBounds("year", now)).toEqual({ from: new Date(2026, 0, 1).getTime(), to: new Date(2027, 0, 1).getTime() });
    const december = new Date(2026, 11, 31, 23, 0, 0);
    expect(new Date(periodBounds("month", december)!.to)).toEqual(new Date(2027, 0, 1));
  });

  it("has no bounds for all runs or an invalid date", () => {
    expect(periodBounds("all", now)).toBeNull();
    expect(periodBounds("week", new Date(Number.NaN))).toBeNull();
  });
});

describe("matchesType", () => {
  it("treats every GPS mode as outdoor, intervals included", () => {
    const modes: RunMode[] = ["free", "distance_goal", "duration_goal", "intervals"];
    for (const mode of modes) expect(matchesType(mode, "outdoor")).toBe(true);
    expect(matchesType("treadmill", "outdoor")).toBe(false);
    expect(matchesType("treadmill", "treadmill")).toBe(true);
    expect(matchesType("intervals", "intervals")).toBe(true);
    expect(matchesType("free", "intervals")).toBe(false);
    expect(matchesType("treadmill", "all")).toBe(true);
  });
});

describe("filterRuns", () => {
  const runs = [
    { id: "monday", startedAt: new Date(2026, 8, 21, 0, 0, 0).getTime(), mode: "free" as RunMode },
    { id: "sunday-before", startedAt: new Date(2026, 8, 20, 23, 59, 59).getTime(), mode: "free" as RunMode },
    { id: "treadmill", startedAt: new Date(2026, 8, 22, 7, 0, 0).getTime(), mode: "treadmill" as RunMode },
    { id: "last-year", startedAt: new Date(2025, 11, 31, 10, 0, 0).getTime(), mode: "intervals" as RunMode },
    { id: "broken", startedAt: Number.NaN, mode: "free" as RunMode },
  ];

  it("filters by period and type together", () => {
    expect(filterRuns(runs, "week", "all", now).map((r) => r.id)).toEqual(["monday", "treadmill"]);
    expect(filterRuns(runs, "week", "outdoor", now).map((r) => r.id)).toEqual(["monday"]);
    expect(filterRuns(runs, "month", "all", now).map((r) => r.id)).toEqual(["monday", "sunday-before", "treadmill"]);
    expect(filterRuns(runs, "all", "intervals", now).map((r) => r.id)).toEqual(["last-year"]);
    // A run without a usable date only shows under "all"
    expect(filterRuns(runs, "all", "all", now)).toHaveLength(5);
  });
});
