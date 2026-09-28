import { describe, expect, it } from "vitest";

import { fitMapView, tilesForView, toBoxPixel, worldPixel } from "./share-map";
import { attributionText, DEFAULT_ATTRIBUTION, tileUrl } from "../map-tiles";

const BOX = { width: 1000, height: 826, padding: 72 };

/** A 1.2 km × 800 m loop around the Champ-de-Mars, as four stretches of a few points. */
const LOOP = [
  [
    { lat: 48.8520, lon: 2.2900 },
    { lat: 48.8556, lon: 2.2986 },
  ],
  [
    { lat: 48.8590, lon: 2.3040 },
    { lat: 48.8560, lon: 2.3060 },
    { lat: 48.8525, lon: 2.2990 },
  ],
];

describe("share map geometry", () => {
  it("projects like the OpenStreetMap tiles (Web Mercator)", () => {
    expect(worldPixel(0, 0, 0)).toEqual({ x: 128, y: 128 });
    // Paris at zoom 15 lands in tile 16598 / 11273
    const paris = worldPixel(48.8566, 2.3522, 15);
    expect(Math.floor(paris.x / 256)).toBe(16598);
    expect(Math.floor(paris.y / 256)).toBe(11273);
    // Poles are clamped, never Infinity
    expect(Number.isFinite(worldPixel(90, 0, 3).y)).toBe(true);
  });

  it("frames the whole route inside the padding, centred, at a zoom whose tiles are drawn near their size", () => {
    const view = fitMapView(LOOP, BOX);
    expect(view).not.toBeNull();
    const v = view!;
    expect(v.scale).toBeGreaterThanOrEqual(Math.SQRT1_2 - 1e-9);
    expect(v.scale).toBeLessThanOrEqual(Math.SQRT2 + 1e-9);
    const pixels = LOOP.flat().map((point) => toBoxPixel(v, BOX, point));
    for (const p of pixels) {
      expect(p.x).toBeGreaterThanOrEqual(BOX.padding - 1e-6);
      expect(p.x).toBeLessThanOrEqual(BOX.width - BOX.padding + 1e-6);
      expect(p.y).toBeGreaterThanOrEqual(BOX.padding - 1e-6);
      expect(p.y).toBeLessThanOrEqual(BOX.height - BOX.padding + 1e-6);
    }
    // One direction fills the inner box: the route is as large as it can be
    const xs = pixels.map((p) => p.x);
    const ys = pixels.map((p) => p.y);
    const fillX = (Math.max(...xs) - Math.min(...xs)) / (BOX.width - 2 * BOX.padding);
    const fillY = (Math.max(...ys) - Math.min(...ys)) / (BOX.height - 2 * BOX.padding);
    expect(Math.max(fillX, fillY)).toBeGreaterThan(0.99);
    // North up: the northernmost point is the highest
    const north = toBoxPixel(v, BOX, { lat: 48.8590, lon: 2.3040 });
    expect(north.y).toBeCloseTo(Math.min(...ys), 6);
  });

  it("covers the whole box with tiles, without gaps, with a handful of them", () => {
    const view = fitMapView(LOOP, BOX)!;
    const tiles = tilesForView(view, BOX);
    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles.length).toBeLessThanOrEqual(40);
    expect(Math.min(...tiles.map((tile) => tile.left))).toBeLessThanOrEqual(0);
    expect(Math.min(...tiles.map((tile) => tile.top))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((tile) => tile.left + tile.size))).toBeGreaterThanOrEqual(BOX.width);
    expect(Math.max(...tiles.map((tile) => tile.top + tile.size))).toBeGreaterThanOrEqual(BOX.height);
    // Every point of the box is inside a tile
    for (const [x, y] of [[1, 1], [BOX.width / 2, BOX.height / 2], [BOX.width - 1, BOX.height - 1], [BOX.width - 1, 1]]) {
      expect(tiles.some((tile) => x >= tile.left && x <= tile.left + tile.size && y >= tile.top && y <= tile.top + tile.size)).toBe(true);
    }
  });

  it("keeps a route of a few metres readable and refuses an empty one", () => {
    const tiny = [[{ lat: 48.8556, lon: 2.2986 }, { lat: 48.85561, lon: 2.29861 }]];
    const view = fitMapView(tiny, BOX)!;
    expect(view.zoom).toBeLessThanOrEqual(19);
    expect(view.scale).toBeLessThanOrEqual(1.5);
    expect(fitMapView([], BOX)).toBeNull();
    expect(fitMapView([[{ lat: Number.NaN, lon: 2 }]], BOX)).toBeNull();
    // A single position still gives a map around it
    expect(fitMapView([[{ lat: 48.8556, lon: 2.2986 }]], BOX)).not.toBeNull();
  });

  it("wraps the tile x around the antimeridian", () => {
    const view = fitMapView([[{ lat: 0, lon: 179.999 }, { lat: 0.001, lon: -179.999 }]], BOX);
    for (const tile of tilesForView(view!, BOX)) {
      expect(tile.x).toBeGreaterThanOrEqual(0);
      expect(tile.x).toBeLessThan(2 ** tile.z);
    }
  });
});

describe("map tiles", () => {
  it("fills a Leaflet URL template", () => {
    expect(tileUrl("https://tile.openstreetmap.org/{z}/{x}/{y}.png", 15, 16597, 11273)).toBe("https://tile.openstreetmap.org/15/16597/11273.png");
    expect(tileUrl("https://{s}.tiles.example/{z}/{x}/{y}{r}.png", 3, 1, 2)).toBe("https://a.tiles.example/3/1/2.png");
  });

  it("draws the attribution as plain text", () => {
    expect(attributionText(DEFAULT_ATTRIBUTION)).toBe("© OpenStreetMap contributors");
  });
});
