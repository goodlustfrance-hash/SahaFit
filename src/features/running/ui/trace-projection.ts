/**
 * Pure helpers to draw a run trace without map tiles (SVG fallback, share image) and to place lap markers.
 *
 * The projection is a local equirectangular one around the centre of the trace (x east, y south for SVG), accurate
 * for the size of a run. Segments are kept apart: two segments are never joined by a line, because nothing was
 * observed between them (pause, signal lost, relocation).
 */

export interface TracePoint {
  lat: number;
  lon: number;
  segment: number;
}

export interface ProjectedPoint {
  x: number;
  y: number;
}

export interface ProjectedTrace {
  /** One polyline per segment, in order. A segment with a single point is kept (drawn as a dot). */
  segments: ProjectedPoint[][];
  start: ProjectedPoint | null;
  end: ProjectedPoint | null;
}

const DEG = Math.PI / 180;
const METERS_PER_DEG_LAT = 111_195;

const isUsable = (point: TracePoint) =>
  Number.isFinite(point.lat) &&
  Number.isFinite(point.lon) &&
  Math.abs(point.lat) <= 90 &&
  Math.abs(point.lon) <= 180 &&
  !(point.lat === 0 && point.lon === 0);

/** Shortest signed longitude difference, safe across the antimeridian. */
const deltaLon = (lon: number, ref: number) => {
  let d = lon - ref;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
};

/**
 * Projects the points into a `width` × `height` box with `padding` on every side, keeping the aspect ratio
 * (1 m east = 1 m north on screen). Invalid points are skipped. An empty input gives an empty trace.
 */
export function projectTrace(points: ReadonlyArray<TracePoint>, width: number, height: number, padding = 8): ProjectedTrace {
  const usable = points.filter(isUsable);
  if (usable.length === 0 || !(width > 0) || !(height > 0)) return { segments: [], start: null, end: null };

  const refLat = usable.reduce((sum, p) => sum + p.lat, 0) / usable.length;
  const refLon = usable[0].lon;
  const cosLat = Math.max(Math.cos(refLat * DEG), 1e-6);
  const local = usable.map((p) => ({
    x: deltaLon(p.lon, refLon) * METERS_PER_DEG_LAT * cosLat,
    y: -(p.lat - refLat) * METERS_PER_DEG_LAT,
    segment: p.segment,
  }));

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of local) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const innerW = Math.max(width - 2 * padding, 1);
  const innerH = Math.max(height - 2 * padding, 1);
  // A single point (or a perfectly still trace) is centred instead of dividing by zero
  const scale = spanX > 0 || spanY > 0 ? Math.min(spanX > 0 ? innerW / spanX : Infinity, spanY > 0 ? innerH / spanY : Infinity) : 1;
  const offsetX = padding + (innerW - spanX * scale) / 2;
  const offsetY = padding + (innerH - spanY * scale) / 2;

  const segments: ProjectedPoint[][] = [];
  let current: ProjectedPoint[] | null = null;
  let currentSegment: number | null = null;
  for (const p of local) {
    const projected = { x: offsetX + (p.x - minX) * scale, y: offsetY + (p.y - minY) * scale };
    if (current === null || p.segment !== currentSegment) {
      current = [];
      segments.push(current);
      currentSegment = p.segment;
    }
    current.push(projected);
  }
  const lastSegment = segments[segments.length - 1];
  return { segments, start: segments[0][0], end: lastSegment[lastSegment.length - 1] };
}

/** SVG path data for one projected segment ("M x y L x y ..."), rounded to 0.1 px. */
export function segmentPath(segment: ReadonlyArray<ProjectedPoint>): string {
  return segment.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
}

export interface TimedTracePoint extends TracePoint {
  /** Cumulative active time of the run at this point (ms). */
  activeMs: number;
}

/**
 * Position of the run at active time `activeMs`: interpolated between the two points around it when they belong to the
 * same segment; otherwise (the moment falls in a gap) the first point recorded after it. null when the run has no point
 * at or after that time.
 */
export function positionAtActiveTime(points: ReadonlyArray<TimedTracePoint>, activeMs: number): { lat: number; lon: number } | null {
  if (!Number.isFinite(activeMs)) return null;
  const index = points.findIndex((p) => p.activeMs >= activeMs);
  if (index < 0) return null;
  const after = points[index];
  const before = index > 0 ? points[index - 1] : null;
  if (!before || before.segment !== after.segment || after.activeMs === before.activeMs) return { lat: after.lat, lon: after.lon };
  const ratio = (activeMs - before.activeMs) / (after.activeMs - before.activeMs);
  return { lat: before.lat + (after.lat - before.lat) * ratio, lon: before.lon + (after.lon - before.lon) * ratio };
}
