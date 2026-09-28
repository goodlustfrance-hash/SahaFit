import { describe, expect, it } from "vitest";

import { groupByPeriod, startOfWeek, toRunListItem, totals } from "./aggregate";

import type { RunSummary } from "./types";
import type { RunListItem } from "./aggregate";

let nextId = 0;
const item = (patch: Partial<RunListItem>): RunListItem => ({
  id: `run-${nextId++}`,
  startedAt: new Date(2026, 8, 22, 7, 0).getTime(),
  mode: "free",
  distanceM: 0,
  distanceSource: "gps",
  activeMs: 0,
  observedMs: 0,
  activeKcal: null,
  calorieStatus: "unavailable",
  steps: null,
  ...patch,
});

// 5 km GPS: 25 min observed (300 s/km) inside 26 min of active time (1 min of signal lost)
const GPS_RUN = item({ distanceM: 5000, activeMs: 1_560_000, observedMs: 1_500_000, activeKcal: 400, calorieStatus: "estimated" });
// 3 km treadmill with a manual distance: 18 min active (360 s/km), nothing observed by GPS
const TREADMILL_RUN = item({ mode: "treadmill", distanceM: 3000, distanceSource: "manual", activeMs: 1_080_000, activeKcal: 200, calorieStatus: "estimated" });

describe("totals", () => {
  it("averages the pace as total time over total distance, each run with the time that produced its distance", () => {
    const result = totals([GPS_RUN, TREADMILL_RUN]);
    expect(result.count).toBe(2);
    expect(result.distanceM).toBe(8000);
    expect(result.activeMs).toBe(2_640_000);
    // (1500 s + 1080 s) / 8 km; the mean of the paces would be 330, the active time of the GPS run 330 too
    expect(result.avgPaceSecPerKm).toBeCloseTo(322.5, 10);
    expect(result.activeKcal).toBe(600);
    expect(result.kcalPartial).toBe(false);
  });

  it("keeps runs without distance out of the pace but in the active time", () => {
    const noDistance = item({ distanceSource: "none", activeMs: 600_000, activeKcal: null, calorieStatus: "unavailable" });
    const result = totals([GPS_RUN, noDistance]);
    expect(result.activeMs).toBe(2_160_000);
    expect(result.avgPaceSecPerKm).toBeCloseTo(300, 10);
  });

  it("sums the available calories and flags missing or partial estimates", () => {
    const noWeight = item({ distanceM: 2000, observedMs: 600_000, activeMs: 600_000, activeKcal: null, calorieStatus: "unavailable" });
    expect(totals([GPS_RUN, noWeight])).toMatchObject({ activeKcal: 400, kcalPartial: true });
    const partial = item({ distanceM: 2000, observedMs: 500_000, activeMs: 600_000, activeKcal: 120, calorieStatus: "partial" });
    expect(totals([GPS_RUN, partial])).toMatchObject({ activeKcal: 520, kcalPartial: true });
    expect(totals([noWeight])).toMatchObject({ activeKcal: null, kcalPartial: false });
  });

  it("sums the step counts and flags runs without one", () => {
    const walk = item({ distanceM: 4000, observedMs: 2_600_000, activeMs: 3_000_000, steps: 5400 });
    const run = item({ distanceM: 5000, observedMs: 1_500_000, activeMs: 1_500_000, steps: 4100.4 });
    const noSteps = item({ distanceM: 2000, observedMs: 600_000, activeMs: 600_000, steps: null });
    expect(totals([walk, run])).toMatchObject({ steps: 9500.4, stepsPartial: false });
    expect(totals([walk, noSteps])).toMatchObject({ steps: 5400, stepsPartial: true });
    expect(totals([noSteps])).toMatchObject({ steps: null, stepsPartial: false });
    expect(totals([item({ steps: Number.NaN }), walk])).toMatchObject({ steps: 5400, stepsPartial: true });
  });

  it("returns zeros without runs and never NaN on corrupt values", () => {
    expect(totals([])).toEqual({
      count: 0,
      distanceM: 0,
      activeMs: 0,
      activeKcal: 0,
      kcalPartial: false,
      steps: 0,
      stepsPartial: false,
      avgPaceSecPerKm: null,
    });
    const corrupt = item({ distanceM: Number.NaN, activeMs: Number.POSITIVE_INFINITY, observedMs: -5, activeKcal: Number.NaN, calorieStatus: "estimated" });
    const result = totals([corrupt]);
    expect(result).toEqual({
      count: 1,
      distanceM: 0,
      activeMs: 0,
      activeKcal: null,
      kcalPartial: false,
      steps: null,
      stepsPartial: false,
      avgPaceSecPerKm: null,
    });
  });
});

describe("groupByPeriod", () => {
  // Wednesday 23 September 2026, local time
  const now = new Date(2026, 8, 23, 18, 30);

  it("returns consecutive weeks starting on Monday, oldest first, with empty weeks kept", () => {
    const at = (...parts: [number, number, number, number, number]) => new Date(...parts).getTime();
    const sundayNight = item({ startedAt: at(2026, 8, 20, 23, 30), distanceM: 1000, observedMs: 300_000, activeMs: 300_000 });
    const mondayMorning = item({ startedAt: at(2026, 8, 21, 0, 10), distanceM: 2000, observedMs: 600_000, activeMs: 600_000 });
    const tooOld = item({ startedAt: new Date(2026, 7, 1, 8, 0).getTime(), distanceM: 9000 });
    const weeks = groupByPeriod([sundayNight, mondayMorning, tooOld], "week", now, 4);

    expect(weeks.map((w) => [w.start.getMonth(), w.start.getDate()])).toEqual([
      [7, 31],
      [8, 7],
      [8, 14],
      [8, 21],
    ]);
    expect(weeks.map((w) => w.count)).toEqual([0, 0, 1, 1]);
    expect(weeks[2].distanceM).toBe(1000);
    expect(weeks[3].distanceM).toBe(2000);
    expect(weeks[0]).toMatchObject({ distanceM: 0, activeMs: 0, activeKcal: 0, avgPaceSecPerKm: null });
    expect(weeks[3].end.getTime()).toBe(new Date(2026, 8, 28).getTime());
  });

  it("keeps Monday midnight across a daylight saving change", () => {
    const weeks = groupByPeriod([], "week", new Date(2026, 3, 2, 12), 3);
    for (const week of weeks) {
      expect(week.start.getDay()).toBe(1);
      expect(week.start.getHours()).toBe(0);
    }
    expect(weeks.map((w) => w.start.getDate())).toEqual([16, 23, 30]);
    expect(startOfWeek(new Date(2026, 2, 29, 12)).getDate()).toBe(23);
  });

  it("groups by calendar month across a year boundary", () => {
    const newYearsEve = new Date(2025, 11, 31, 22, 0).getTime();
    const december = item({ startedAt: newYearsEve, distanceM: 5000, observedMs: 1_500_000, activeMs: 1_500_000 });
    const january = item({ startedAt: new Date(2026, 0, 1, 0, 30).getTime(), distanceM: 3000, observedMs: 900_000, activeMs: 900_000 });
    const months = groupByPeriod([december, january], "month", new Date(2026, 0, 15), 3);
    expect(months.map((m) => [m.start.getFullYear(), m.start.getMonth(), m.start.getDate()])).toEqual([
      [2025, 10, 1],
      [2025, 11, 1],
      [2026, 0, 1],
    ]);
    expect(months.map((m) => m.distanceM)).toEqual([0, 5000, 3000]);
    expect(months[2].end.getTime()).toBe(new Date(2026, 1, 1).getTime());
  });

  it("returns nothing for an invalid count or date", () => {
    expect(groupByPeriod([GPS_RUN], "week", now, 0)).toEqual([]);
    expect(groupByPeriod([GPS_RUN], "week", now, Number.NaN)).toEqual([]);
    expect(groupByPeriod([GPS_RUN], "month", new Date(Number.NaN), 3)).toEqual([]);
  });
});

describe("toRunListItem", () => {
  it("copies the list fields from a summary", () => {
    const summary = {
      startedAt: 1_000,
      distanceM: 5000,
      distanceSource: "gps",
      activeMs: 1_560_000,
      observedMs: 1_500_000,
      calories: { status: "partial", activeKcal: 380, reason: null, weightKg: null, model: "m" },
      steps: { source: "motion", status: "estimated", count: 5200, cadenceSpm: 170, coverage: 0.9 },
    } as unknown as RunSummary;
    expect(toRunListItem({ id: "a", mode: "free", startedAt: 999, summary })).toEqual({
      id: "a",
      startedAt: 1_000,
      mode: "free",
      distanceM: 5000,
      distanceSource: "gps",
      activeMs: 1_560_000,
      observedMs: 1_500_000,
      activeKcal: 380,
      calorieStatus: "partial",
      steps: 5200,
    });
  });
});
