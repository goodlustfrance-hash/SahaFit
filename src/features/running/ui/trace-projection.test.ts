import { describe, expect, it } from "vitest";

import { positionAtActiveTime, projectTrace, segmentPath } from "./trace-projection";

const P = (lat: number, lon: number, segment = 0) => ({ lat, lon, segment });

describe("projectTrace", () => {
  it("returns an empty trace without usable points", () => {
    expect(projectTrace([], 100, 100)).toEqual({ segments: [], start: null, end: null });
    expect(projectTrace([P(Number.NaN, 2), P(0, 0), P(95, 2)], 100, 100).segments).toHaveLength(0);
  });

  it("centres a single point", () => {
    const trace = projectTrace([P(48.85, 2.35)], 200, 100, 10);
    expect(trace.segments).toEqual([[{ x: 100, y: 50 }]]);
    expect(trace.start).toEqual(trace.end);
  });

  it("keeps segments apart and never joins them", () => {
    const trace = projectTrace([P(48.85, 2.35, 0), P(48.851, 2.35, 0), P(48.86, 2.36, 1), P(48.861, 2.36, 1)], 300, 300);
    expect(trace.segments).toHaveLength(2);
    expect(trace.segments[0]).toHaveLength(2);
    expect(trace.segments[1]).toHaveLength(2);
  });

  it("keeps the aspect ratio: 1 m east and 1 m north have the same length on screen", () => {
    // ~111 m north then ~111 m east at 45° latitude
    const lat = 45;
    const dLon = 0.001 / Math.cos((lat * Math.PI) / 180);
    const trace = projectTrace([P(lat, 0), P(lat + 0.001, 0), P(lat + 0.001, dLon)], 400, 400, 0);
    const [a, b, c] = trace.segments[0];
    const north = Math.hypot(b.x - a.x, b.y - a.y);
    const east = Math.hypot(c.x - b.x, c.y - b.y);
    expect(Math.abs(north - east) / north).toBeLessThan(0.01);
    // North is up on screen
    expect(b.y).toBeLessThan(a.y);
  });

  it("stays inside the box with its padding", () => {
    const trace = projectTrace([P(48.8, 2.3), P(48.9, 2.5), P(48.85, 2.4)], 320, 200, 14);
    for (const p of trace.segments.flat()) {
      expect(p.x).toBeGreaterThanOrEqual(14 - 1e-9);
      expect(p.x).toBeLessThanOrEqual(306 + 1e-9);
      expect(p.y).toBeGreaterThanOrEqual(14 - 1e-9);
      expect(p.y).toBeLessThanOrEqual(186 + 1e-9);
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    }
  });

  it("does not break across the antimeridian", () => {
    const trace = projectTrace([P(0.5, 179.9995), P(0.5, -179.9995)], 100, 100, 0);
    const [a, b] = trace.segments[0];
    expect(Math.abs(b.x - a.x)).toBeCloseTo(100, 6);
  });

  it("formats an SVG path", () => {
    expect(segmentPath([{ x: 1, y: 2 }, { x: 3.14159, y: 4 }])).toBe("M1.0 2.0 L3.1 4.0");
  });
});

describe("positionAtActiveTime", () => {
  const points = [
    { lat: 48, lon: 2, segment: 0, activeMs: 0 },
    { lat: 48.001, lon: 2, segment: 0, activeMs: 10_000 },
    { lat: 48.01, lon: 2.01, segment: 1, activeMs: 30_000 },
  ];

  it("interpolates within a segment", () => {
    expect(positionAtActiveTime(points, 5_000)).toEqual({ lat: 48.0005, lon: 2 });
  });

  it("uses the first point after a gap instead of drawing across it", () => {
    expect(positionAtActiveTime(points, 20_000)).toEqual({ lat: 48.01, lon: 2.01 });
  });

  it("returns null after the last point or for an invalid time", () => {
    expect(positionAtActiveTime(points, 40_000)).toBeNull();
    expect(positionAtActiveTime(points, Number.NaN)).toBeNull();
  });
});
