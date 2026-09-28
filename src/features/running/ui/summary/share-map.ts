/**
 * Web Mercator geometry of the share image map (the projection of the OpenStreetMap tiles): which zoom frames the
 * route in a box, which tiles cover the box and where a position lands in it. Pure, no network, no canvas.
 */
import { TILE_MAX_ZOOM, TILE_SIZE } from "../map-tiles";

import type { TraceLatLon, TracePixel } from "./share-trace";

/** Mercator stops at ±85.0511° (the tiles are square). */
const MAX_LATITUDE = 85.05112878;
/** Even a route across a continent is drawn on a map. */
const MIN_ZOOM = 2;
/** A route of a few metres is not zoomed in beyond the tiles, nor stretched more than this. */
const MAX_UPSCALE = 1.5;

export interface MapBox {
  width: number;
  height: number;
  /** Margin kept free around the route on every side (pixels). */
  padding: number;
}

export interface MapView {
  zoom: number;
  /** Box pixels per tile pixel. */
  scale: number;
  /** Centre of the box in world pixels at `zoom`. */
  centerX: number;
  centerY: number;
}

export interface TilePlacement {
  /** Tile address (x wrapped around the antimeridian). */
  z: number;
  x: number;
  y: number;
  /** Top left corner and side in box pixels. */
  left: number;
  top: number;
  size: number;
}

const isCoordinate = (p: TraceLatLon) =>
  Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;

/** World pixel of a position at `zoom` (0,0 = north-west corner of the world). */
export function worldPixel(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const size = TILE_SIZE * 2 ** zoom;
  const clamped = Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, lat));
  const sin = Math.sin((clamped * Math.PI) / 180);
  return {
    x: ((lon + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

/** The zoom and centre that frame every position of the route in the box, north up. Null without a position. */
export function fitMapView(polylines: readonly TraceLatLon[][], box: MapBox): MapView | null {
  const points = polylines.flat().filter(isCoordinate);
  const innerW = box.width - 2 * box.padding;
  const innerH = box.height - 2 * box.padding;
  if (points.length === 0 || !(innerW > 0) || !(innerH > 0)) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    const { x, y } = worldPixel(point.lat, point.lon, 0);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  // Zoom (continuous) at which the route exactly fills the inner box. Rounded, the tiles are drawn between 1/√2 and √2
  // times their size: sharp enough, and never dozens of tiles for one image
  const fit = Math.log2(Math.min(maxX > minX ? innerW / (maxX - minX) : Infinity, maxY > minY ? innerH / (maxY - minY) : Infinity));
  const zoom = Number.isFinite(fit) ? Math.max(MIN_ZOOM, Math.min(TILE_MAX_ZOOM, Math.round(fit))) : TILE_MAX_ZOOM - 2;
  const scale = Number.isFinite(fit) ? Math.min(MAX_UPSCALE, 2 ** (fit - zoom)) : 1;
  const factor = 2 ** zoom;
  return { zoom, scale, centerX: ((minX + maxX) / 2) * factor, centerY: ((minY + maxY) / 2) * factor };
}

/** Tiles covering the whole box (not only the route), with where to draw them. */
export function tilesForView(view: MapView, box: Pick<MapBox, "width" | "height">): TilePlacement[] {
  const count = 2 ** view.zoom;
  const left = view.centerX - box.width / 2 / view.scale;
  const top = view.centerY - box.height / 2 / view.scale;
  const right = view.centerX + box.width / 2 / view.scale;
  const bottom = view.centerY + box.height / 2 / view.scale;
  const tiles: TilePlacement[] = [];
  for (let ty = Math.floor(top / TILE_SIZE); ty <= Math.floor((bottom - 1e-9) / TILE_SIZE); ty++) {
    if (ty < 0 || ty >= count) continue;
    for (let tx = Math.floor(left / TILE_SIZE); tx <= Math.floor((right - 1e-9) / TILE_SIZE); tx++) {
      tiles.push({
        z: view.zoom,
        x: ((tx % count) + count) % count,
        y: ty,
        left: (tx * TILE_SIZE - left) * view.scale,
        top: (ty * TILE_SIZE - top) * view.scale,
        size: TILE_SIZE * view.scale,
      });
    }
  }
  return tiles;
}

/** Box pixel of a position. */
export function toBoxPixel(view: MapView, box: Pick<MapBox, "width" | "height">, point: TraceLatLon): TracePixel {
  const world = worldPixel(point.lat, point.lon, view.zoom);
  return { x: box.width / 2 + (world.x - view.centerX) * view.scale, y: box.height / 2 + (world.y - view.centerY) * view.scale };
}
