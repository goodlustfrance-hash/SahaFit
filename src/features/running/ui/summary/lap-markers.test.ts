import { describe, expect, it } from "vitest";

import { lapMarkerPositions } from "./lap-markers";

import type { Lap, TrackPoint } from "../../model/types";

const point = (i: number, distanceM: number, segment = 0): TrackPoint => ({
  seq: i,
  t: i * 1000,
  lat: 48 + distanceM / 100_000,
  lon: 2,
  sLat: 48 + distanceM / 100_000,
  sLon: 2,
  accuracy: 5,
  altitude: null,
  segment,
  distanceM,
  activeMs: i * 1000,
});

const lap = (index: number, distanceM: number, kind: Lap["kind"] = "auto"): Lap => ({
  index,
  kind,
  startActiveMs: 0,
  endActiveMs: 0,
  durationMs: 1,
  distanceM,
  paceSecPerKm: null,
  complete: kind !== "final",
});

describe("lapMarkerPositions", () => {
  it("interpolates each boundary between the points around it and skips the final lap", () => {
    const track = [0, 400, 800, 1200, 1600, 2000, 2400].map((d, i) => point(i, d));
    const markers = lapMarkerPositions(track, [lap(0, 1000), lap(1, 1000), lap(2, 400, "final")]);
    expect(markers).toHaveLength(2);
    expect(markers[0].number).toBe(1);
    expect(markers[0].lat).toBeCloseTo(48 + 1000 / 100_000, 9);
    expect(markers[1].lat).toBeCloseTo(48 + 2000 / 100_000, 9);
  });

  it("does not interpolate across two segments", () => {
    const track = [point(0, 0, 0), point(1, 900, 0), point(2, 900, 1), point(3, 1100, 1)];
    const [marker] = lapMarkerPositions(track, [lap(0, 1000)]);
    // Between points 2 and 3 of segment 1
    expect(marker.lat).toBeCloseTo(48 + 1000 / 100_000, 9);
  });

  it("returns nothing without a track", () => {
    expect(lapMarkerPositions([], [lap(0, 1000)])).toEqual([]);
  });
});
