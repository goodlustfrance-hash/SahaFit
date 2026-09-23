import { describe, expect, it } from "vitest";

import { computeLaps, paceSecPerKm } from "./laps";

import type { TrackPoint } from "../types";

/** A point every 10 s at 3 m/s, in one segment unless given. */
const trace = (count: number, segmentOf: (index: number) => number = () => 0): TrackPoint[] =>
  Array.from({ length: count }, (_, index) => ({
    seq: index,
    t: index * 10_000,
    lat: 0,
    lon: 0,
    sLat: 0,
    sLon: 0,
    accuracy: 5,
    altitude: null,
    segment: segmentOf(index),
    distanceM: index * 30,
    activeMs: index * 10_000,
  }));

const base = { manual: [], autoLapMeters: 100, totalDistanceM: 270, activeMs: 90_000, finished: true, gaps: [], perLapDistance: true };

describe("computeLaps", () => {
  it("interpolates automatic laps and adds the final lap", () => {
    const laps = computeLaps({ ...base, track: trace(10) });
    expect(laps.map((lap) => [lap.kind, lap.distanceM, Math.round(lap.durationMs)])).toEqual([
      ["auto", 100, 33_333],
      ["auto", 100, 33_333],
      ["final", 70, 23_333],
    ]);
    expect(laps[0].complete).toBe(true);
    expect(laps[2].complete).toBe(false);
  });

  it("restarts the automatic count after a manual lap", () => {
    const laps = computeLaps({ ...base, track: trace(10), manual: [{ activeMs: 15_000, distanceM: 45, pointCount: 2 }] });
    expect(laps.map((lap) => [lap.kind, lap.distanceM])).toEqual([
      ["manual", 45],
      ["auto", 100],
      ["auto", 100],
      ["final", 25],
    ]);
    expect(laps[1].startActiveMs).toBe(15_000);
  });

  it("marks a lap overlapping a gap as incomplete and gives no pace under 1 m", () => {
    const laps = computeLaps({ ...base, track: trace(10), gaps: [[40_000, 45_000]] });
    expect(laps.map((lap) => lap.complete)).toEqual([true, false, false]);
    expect(paceSecPerKm(10_000, 0.5)).toBeNull();
    expect(paceSecPerKm(300_000, 1000)).toBe(300);
  });

  it("gives no lap distance when the distance is only known for the whole run", () => {
    const whole = computeLaps({ ...base, track: [], autoLapMeters: null, perLapDistance: false });
    expect(whole).toHaveLength(1);
    expect(whole[0].distanceM).toBe(270);
    const manual = [{ activeMs: 30_000, distanceM: 0, pointCount: 0 }];
    const split = computeLaps({ ...base, track: [], autoLapMeters: null, perLapDistance: false, manual });
    expect(split.map((lap) => [lap.kind, lap.distanceM, lap.paceSecPerKm])).toEqual([
      ["manual", 0, null],
      ["final", 0, null],
    ]);
  });
});
