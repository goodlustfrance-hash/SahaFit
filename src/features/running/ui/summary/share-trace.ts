/**
 * Route image for sharing, privacy first.
 *
 * A shared route can reveal where the runner lives, so the part of the trace near the start and the finish is never
 * drawn: the first and last `hideM` metres of counted distance are removed, and so is every point closer than `hideM`
 * (straight line, smoothed positions) to the start or the finish (a loop around the home block would otherwise show
 * it). What remains is drawn one polyline per segment and per visible stretch: a removed part or an unobserved gap is
 * never bridged by a straight line. No coordinate leaves this module: the caller only gets canvas pixels.
 *
 * The start is not trusted to a single point: a coarse first fix (network position at a cold start, up to 3 times its
 * reported accuracy away from the door) is kept by the engine as the first track point. Every point from the first
 * one up to the first accurate one (within the first `hideM` of counted distance) is a start anchor, raw and smoothed;
 * the same from the end for the finish. When no point there is accurate, all of them are anchors (more is hidden).
 */
import { haversineM, wrapLongitude } from "../../model/geo";
import { DEFAULT_ENGINE_CONFIG } from "../../model/config";

import type { TrackPoint } from "../../model/types";

export const SHARE_HIDDEN_DISTANCE_M = 200;

/** A point this accurate (reported accuracy, m) is trusted as the real start or finish. */
export const SHARE_ANCHOR_ACCURACY_M = DEFAULT_ENGINE_CONFIG.goodAccuracyM;

export interface TraceLatLon {
  lat: number;
  lon: number;
}

export interface TracePixel {
  x: number;
  y: number;
}

const isCoordinate = (lat: number, lon: number) =>
  Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

const isAccurate = (point: TrackPoint) =>
  typeof point.accuracy === "number" && Number.isFinite(point.accuracy) && point.accuracy >= 0 && point.accuracy <= SHARE_ANCHOR_ACCURACY_M;

/**
 * Positions that may be the real start (or, with the points reversed, the real finish): the first point and the next
 * ones up to the first accurate one, never beyond `hideM` of counted distance from the edge.
 */
function edgeAnchors(ordered: readonly TrackPoint[], hideM: number): TraceLatLon[] {
  const edge = ordered[0].distanceM;
  const anchors: TraceLatLon[] = [];
  for (const point of ordered) {
    if (anchors.length > 0 && Math.abs(point.distanceM - edge) > hideM) break;
    anchors.push({ lat: point.lat, lon: point.lon }, { lat: point.sLat, lon: point.sLon });
    if (isAccurate(point)) break;
  }
  return anchors;
}

/** Visible stretches of the route (smoothed positions), each with at least two points. Empty when nothing can be shown. */
export function shareableTrace(track: readonly TrackPoint[], hideM: number = SHARE_HIDDEN_DISTANCE_M): TraceLatLon[][] {
  const points = track.filter((p) => isCoordinate(p.lat, p.lon) && isCoordinate(p.sLat, p.sLon) && Number.isFinite(p.distanceM));
  if (points.length < 2 || !(hideM >= 0)) return [];

  const startDistance = points[0].distanceM;
  const endDistance = points[points.length - 1].distanceM;
  // Possible real start and finish (raw and smoothed): a drawn point must be far from all of them
  const anchors: TraceLatLon[] = [...edgeAnchors(points, hideM), ...edgeAnchors([...points].reverse(), hideM)];

  const visible = (point: TrackPoint) =>
    point.distanceM >= startDistance + hideM &&
    point.distanceM <= endDistance - hideM &&
    anchors.every((anchor) => haversineM(anchor.lat, anchor.lon, point.sLat, point.sLon) >= hideM);

  const polylines: TraceLatLon[][] = [];
  let current: TraceLatLon[] = [];
  let currentSegment: number | null = null;
  const close = () => {
    if (current.length >= 2) polylines.push(current);
    current = [];
  };

  for (const point of points) {
    if (!visible(point)) {
      close();
      currentSegment = null;
      continue;
    }
    if (currentSegment !== null && point.segment !== currentSegment) close();
    currentSegment = point.segment;
    current.push({ lat: point.sLat, lon: point.sLon });
  }
  close();
  return polylines;
}

export interface FitBox {
  width: number;
  height: number;
  /** Margin kept free on every side (pixels). */
  padding: number;
}

/**
 * Projects the polylines into a box (equirectangular around their centre, north up), keeping the proportions and
 * centring the drawing. Null when there is nothing with an extent to draw.
 */
export function fitTrace(polylines: readonly TraceLatLon[][], box: FitBox): TracePixel[][] | null {
  const all = polylines.flat();
  if (all.length < 2) return null;
  const origin = all[0];
  const meanLat = all.reduce((sum, p) => sum + p.lat, 0) / all.length;
  const cos = Math.max(Math.cos((meanLat * Math.PI) / 180), 1e-6);
  const local = polylines.map((line) => line.map((p) => ({ x: wrapLongitude(p.lon - origin.lon) * cos, y: p.lat - origin.lat })));

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of local.flat()) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const innerW = box.width - 2 * box.padding;
  const innerH = box.height - 2 * box.padding;
  if (!(innerW > 0) || !(innerH > 0) || !(Math.max(spanX, spanY) > 0)) return null;

  const scale = Math.min(spanX > 0 ? innerW / spanX : Infinity, spanY > 0 ? innerH / spanY : Infinity);
  const offsetX = box.padding + (innerW - spanX * scale) / 2;
  const offsetY = box.padding + (innerH - spanY * scale) / 2;
  const pixels = local.map((line) => line.map((p) => ({ x: offsetX + (p.x - minX) * scale, y: offsetY + (maxY - p.y) * scale })));
  return pixels.every((line) => line.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) ? pixels : null;
}
