/**
 * Geodesy helpers for the running engine.
 *
 * - Distances use the haversine formula on a sphere of mean radius (IUGG R1 = 6 371 008.8 m). Compared with the WGS84
 *   ellipsoid the error is below 0.5 %, far below GPS noise, and it is stable at any scale (no cancellation for
 *   small distances, unlike the spherical law of cosines).
 * - The Kalman filter works in a local tangent plane (equirectangular projection around an origin: x east, y north,
 *   metres). Its distortion grows with the distance from the origin (about 0.02 % at 1 km), so the engine re-centres
 *   the plane regularly and measures the counted distance with haversine, never in the plane.
 * - Longitudes are wrapped so that nothing breaks across the antimeridian (±180°).
 */

/** Mean Earth radius (IUGG R1), metres. */
export const EARTH_RADIUS_M = 6_371_008.8;

export interface LatLon {
  lat: number;
  lon: number;
}

/** Position in a local tangent plane, metres: x towards the east, y towards the north. */
export interface LocalPoint {
  x: number;
  y: number;
}

const DEG = Math.PI / 180;
/** Below this cosine (about 0.00006° from a pole) the projection is clamped instead of dividing by ~0. */
const MIN_COS = 1e-9;

/** Wraps a longitude difference (or a longitude) into [-180, 180). */
export function wrapLongitude(lon: number): number {
  if (lon >= -180 && lon < 180) return lon;
  const wrapped = ((((lon + 180) % 360) + 360) % 360) - 180;
  return wrapped;
}

/** Great-circle distance in metres between two positions given in degrees. */
export function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const phi1 = lat1 * DEG;
  const phi2 = lat2 * DEG;
  const dPhi = phi2 - phi1;
  const dLambda = wrapLongitude(lon2 - lon1) * DEG;
  const sinPhi = Math.sin(dPhi / 2);
  const sinLambda = Math.sin(dLambda / 2);
  const a = sinPhi * sinPhi + Math.cos(phi1) * Math.cos(phi2) * sinLambda * sinLambda;
  // Rounding can push `a` slightly outside [0, 1], which would give NaN in sqrt/asin
  const clamped = Math.min(1, Math.max(0, a));
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(clamped));
}

const originCos = (origin: LatLon) => Math.max(Math.cos(origin.lat * DEG), MIN_COS);

/** Projects (lat, lon) into the local plane centred on `origin` (equirectangular). */
export function toLocal(origin: LatLon, lat: number, lon: number): LocalPoint {
  return {
    x: wrapLongitude(lon - origin.lon) * DEG * EARTH_RADIUS_M * originCos(origin),
    y: (lat - origin.lat) * DEG * EARTH_RADIUS_M,
  };
}

/** Inverse of toLocal. The latitude is clamped to [-90, 90] and the longitude wrapped to [-180, 180). */
export function fromLocal(origin: LatLon, x: number, y: number): LatLon {
  const lat = origin.lat + y / (EARTH_RADIUS_M * DEG);
  const lon = origin.lon + x / (EARTH_RADIUS_M * DEG * originCos(origin));
  return { lat: Math.min(90, Math.max(-90, lat)), lon: wrapLongitude(lon) };
}

/**
 * Scale factor between the x axis of a plane centred on `from` and one centred on `to` (ratio of the cosines of
 * their latitudes). Used to re-centre the filter state without changing what it represents.
 */
export function localScaleX(from: LatLon, to: LatLon): number {
  return originCos(to) / originCos(from);
}
