import { describe, expect, it } from "vitest";

import { EARTH_RADIUS_M, fromLocal, haversineM, localScaleX, toLocal, wrapLongitude } from "./geo";

describe("haversineM", () => {
  it("gives 111 195 m for one degree of latitude (±1 m)", () => {
    expect(haversineM(0, 0, 1, 0)).toBeCloseTo(111_195, -0.3);
    expect(Math.abs(haversineM(45, 3, 46, 3) - 111_195.08)).toBeLessThan(1);
  });

  it("matches an independently computed distance, Notre-Dame de Paris → Eiffel tower", () => {
    // Reference values computed outside this code: spherical law of cosines on the same radius (4 098.946 m)
    // and Vincenty on the WGS84 ellipsoid (4 111.087 m)
    const distance = haversineM(48.852968, 2.349902, 48.85837, 2.294481);
    expect(Math.abs(distance - 4098.946)).toBeLessThan(0.5);
    expect(Math.abs(distance - 4111.087) / 4111.087).toBeLessThan(0.005);
  });

  it("is symmetric and zero for identical points", () => {
    expect(haversineM(48.1, 2.2, 48.3, 2.6)).toBe(haversineM(48.3, 2.6, 48.1, 2.2));
    expect(haversineM(48.1, 2.2, 48.1, 2.2)).toBe(0);
    expect(haversineM(-33.9, 151.2, -33.9, 151.2)).toBe(0);
  });

  it("is safe across the antimeridian and never NaN", () => {
    expect(haversineM(0, 179.999, 0, -179.999)).toBeCloseTo(222.39, 1);
    expect(haversineM(60, 179.99, 60, -179.99)).toBeCloseTo(1111.95, 1);
    expect(haversineM(0, 0, 0, 180)).toBeCloseTo(Math.PI * EARTH_RADIUS_M, 3);
    expect(Number.isNaN(haversineM(90, 0, -90, 0))).toBe(false);
  });
});

describe("local projection", () => {
  const origin = { lat: 48.8556, lon: 2.2986 };

  it("round-trips within a millimetre near the origin", () => {
    for (const [lat, lon] of [
      [48.86, 2.3],
      [48.85, 2.28],
      [48.8556, 2.2986],
    ]) {
      const local = toLocal(origin, lat, lon);
      const back = fromLocal(origin, local.x, local.y);
      expect(haversineM(lat, lon, back.lat, back.lon)).toBeLessThan(0.001);
    }
  });

  it("uses x east and y north, in metres consistent with haversine within 1 km", () => {
    const north = fromLocal(origin, 0, 1000);
    const east = fromLocal(origin, 1000, 0);
    expect(north.lat).toBeGreaterThan(origin.lat);
    expect(east.lon).toBeGreaterThan(origin.lon);
    expect(haversineM(origin.lat, origin.lon, north.lat, north.lon)).toBeCloseTo(1000, 3);
    expect(Math.abs(haversineM(origin.lat, origin.lon, east.lat, east.lon) - 1000)).toBeLessThan(0.01);
  });

  it("stays continuous across the antimeridian", () => {
    const near = { lat: -17, lon: 179.9995 };
    const local = toLocal(near, -17, -179.9995);
    expect(local.x).toBeGreaterThan(0);
    expect(local.x).toBeLessThan(200);
    const back = fromLocal(near, local.x, local.y);
    expect(back.lon).toBeCloseTo(-179.9995, 9);
    expect(wrapLongitude(190)).toBe(-170);
    expect(wrapLongitude(-190)).toBe(170);
  });

  it("gives the x scale between two origins", () => {
    expect(localScaleX(origin, origin)).toBe(1);
    expect(localScaleX({ lat: 0, lon: 0 }, { lat: 60, lon: 0 })).toBeCloseTo(0.5, 12);
  });
});
