import { describe, expect, it } from "vitest";

import { replay } from "../../model/track-engine";
import { testRunConfig } from "../../model/test-utils/synthetic-track";
import { fromLocal, haversineM } from "../../model/geo";
import { fitTrace, shareableTrace } from "./share-trace";

import type { RunRecord, TrackPoint } from "../../model/types";

const ORIGIN = { lat: 48.8556, lon: 2.2986 };

/** Points every `step` metres along local (x, y) positions, with cumulative counted distance. */
function trackFrom(positions: Array<{ x: number; y: number; segment?: number }>): TrackPoint[] {
  let distance = 0;
  return positions.map((position, index) => {
    if (index > 0) {
      const previous = positions[index - 1];
      if ((previous.segment ?? 0) === (position.segment ?? 0)) distance += Math.hypot(position.x - previous.x, position.y - previous.y);
    }
    const { lat, lon } = fromLocal(ORIGIN, position.x, position.y);
    return {
      seq: index,
      t: index * 1000,
      lat,
      lon,
      sLat: lat,
      sLon: lon,
      accuracy: 5,
      altitude: null,
      segment: position.segment ?? 0,
      distanceM: distance,
      activeMs: index * 1000,
    };
  });
}

const line = (fromY: number, toY: number, step = 10, x = 0, segment = 0) =>
  Array.from({ length: Math.floor((toY - fromY) / step) + 1 }, (_, i) => ({ x, y: fromY + i * step, segment }));

describe("shareableTrace", () => {
  it("hides the first and last 200 m of a straight run", () => {
    const track = trackFrom(line(0, 1000));
    const polylines = shareableTrace(track);
    expect(polylines).toHaveLength(1);
    const start = track[0];
    const end = track[track.length - 1];
    for (const point of polylines[0]) {
      expect(haversineM(start.lat, start.lon, point.lat, point.lon)).toBeGreaterThanOrEqual(199.9);
      expect(haversineM(end.lat, end.lon, point.lat, point.lon)).toBeGreaterThanOrEqual(199.9);
    }
    // 200 m .. 800 m every 10 m
    expect(polylines[0].length).toBe(61);
  });

  it("hides everything near home on a loop that comes back to the start", () => {
    // Out 500 m north, 50 m east, back 500 m south: the return leg passes within 50 m of the start
    const out = line(0, 500).map((p) => ({ ...p }));
    const back = line(0, 500)
      .reverse()
      .map((p) => ({ ...p, x: 50 }));
    const track = trackFrom([...out, ...back]);
    const start = track[0];
    for (const point of shareableTrace(track).flat()) {
      expect(haversineM(start.lat, start.lon, point.lat, point.lon)).toBeGreaterThanOrEqual(199.9);
    }
  });

  it("returns nothing for a run too short to hide both ends", () => {
    expect(shareableTrace(trackFrom(line(0, 350)))).toEqual([]);
    expect(shareableTrace([])).toEqual([]);
  });

  it("hides the home block even when the first fix of the run is a coarse cold-start position", () => {
    // Replayed by the engine: a network position 150 m north of the door (70 m accuracy) is kept as the first track
    // point, then the real run from the door: 150 m south, a loop of the home block (radius 150 m), 1.5 km east
    const T = Date.UTC(2026, 8, 20, 7, 0, 0);
    const records: RunRecord[] = [{ kind: "event", seq: 0, type: "start", at: T }];
    let seq = 1;
    let t = T + 1_000;
    const fix = (x: number, y: number, accuracy: number) => {
      const { lat, lon } = fromLocal(ORIGIN, x, y);
      records.push({ kind: "fix", seq: seq++, timestamp: t, receivedAt: t + 100, lat, lon, accuracy, altitude: null, altitudeAccuracy: null, speed: null, heading: null });
      t += 1_000;
    };
    fix(0, 150, 70);
    for (let y = 0; y > -150; y -= 3) fix(0, y, 5);
    for (let a = -Math.PI / 2; a < (3 * Math.PI) / 2; a += 3 / 150) fix(150 * Math.cos(a), 150 * Math.sin(a), 5);
    for (let x = 0; x <= 1_500; x += 3) fix(x, -150, 5);
    records.push({ kind: "event", seq: seq++, type: "finish", at: t });

    const { track } = replay(records, testRunConfig());
    expect(track[0].accuracy).toBe(70);
    const drawn = shareableTrace(track).flat();
    expect(drawn.length).toBeGreaterThan(100);
    for (const point of drawn) expect(haversineM(ORIGIN.lat, ORIGIN.lon, point.lat, point.lon)).toBeGreaterThanOrEqual(199.9);
  });

  it("hides the real finish when the last point is coarse", () => {
    const track = trackFrom(line(0, 1000));
    // The last fix is a network position 150 m east of the finish
    const last = track[track.length - 1];
    const moved = fromLocal(ORIGIN, 150, 1000);
    track[track.length - 1] = { ...last, lat: moved.lat, lon: moved.lon, sLat: moved.lat, sLon: moved.lon, accuracy: 60 };
    const finish = track[track.length - 2];
    const drawn = shareableTrace(track).flat();
    expect(drawn.length).toBeGreaterThan(0);
    for (const point of drawn) expect(haversineM(finish.lat, finish.lon, point.lat, point.lon)).toBeGreaterThanOrEqual(199.9);
  });

  it("never joins two segments", () => {
    const track = trackFrom([...line(0, 600, 10, 0, 0), ...line(0, 600, 10, 300, 1)]);
    const polylines = shareableTrace(track);
    expect(polylines.length).toBeGreaterThanOrEqual(2);
    for (const polyline of polylines) {
      const lons = new Set(polyline.map((p) => p.lon.toFixed(6)));
      expect(lons.size).toBe(1);
    }
  });
});

describe("fitTrace", () => {
  it("keeps the proportions and stays inside the box", () => {
    const polylines = shareableTrace(trackFrom(line(0, 2000)));
    const pixels = fitTrace(polylines, { width: 1000, height: 500, padding: 50 });
    expect(pixels).not.toBeNull();
    for (const p of pixels!.flat()) {
      expect(p.x).toBeGreaterThanOrEqual(50 - 1e-9);
      expect(p.x).toBeLessThanOrEqual(950 + 1e-9);
      expect(p.y).toBeGreaterThanOrEqual(50 - 1e-9);
      expect(p.y).toBeLessThanOrEqual(450 + 1e-9);
    }
    // A north-south line: vertical, north at the top
    const ys = pixels![0].map((p) => p.y);
    expect(ys[0]).toBeGreaterThan(ys[ys.length - 1]);
    expect(new Set(pixels![0].map((p) => Math.round(p.x))).size).toBe(1);
  });

  it("returns null without an extent", () => {
    expect(fitTrace([], { width: 100, height: 100, padding: 10 })).toBeNull();
    expect(fitTrace([[{ lat: 1, lon: 1 }, { lat: 1, lon: 1 }]], { width: 100, height: 100, padding: 10 })).toBeNull();
  });
});
