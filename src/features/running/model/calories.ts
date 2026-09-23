/**
 * Active calorie estimate for walking and running, from MET values of the
 * 2011 Compendium of Physical Activities (Ainsworth BE et al., Med Sci Sports Exerc 2011;43(8):1575-81),
 * "walking" (17xxx) and "running" (12xxx) categories, level ground.
 *
 * Convention (1 MET = 3.5 ml O2/kg/min, 5 kcal per litre of O2):
 *   total kcal  ≈ MET × 3.5 × weight_kg / 200 × minutes
 *   active kcal ≈ max(MET − 1, 0) × 3.5 × weight_kg / 200 × minutes   (energy above a conventional rest of 1 MET)
 *
 * The estimate is computed interval by interval from the speed of each interval and summed, so walking or
 * recovery phases never get the MET of the fast phases. It is an energy estimate, never a measure of fat lost.
 */

export const CALORIE_MODEL = "compendium-2011-met-v1";

interface MetRow {
  /** Upper-bound speed of the row, km/h. */
  kmh: number;
  met: number;
  /** Compendium activity code (for traceability). */
  code: string;
}

/** Standing quietly (code 07040). Used below the slowest walking speed. */
const STANDING_MET = 1.3;

/** Walking, level, firm surface. mph converted to km/h (× 1.609344). */
const WALKING: MetRow[] = [
  { kmh: 3.2, met: 2.8, code: "17152" }, // 2.0 mph
  { kmh: 4.0, met: 3.0, code: "17170" }, // 2.5 mph
  { kmh: 4.8, met: 3.5, code: "17190" }, // 2.8-3.2 mph
  { kmh: 5.6, met: 4.3, code: "17200" }, // 3.5 mph
  { kmh: 6.4, met: 5.0, code: "17220" }, // 4.0 mph
  { kmh: 7.2, met: 7.0, code: "17230" }, // 4.5 mph
];

/** Running, level. */
const RUNNING: MetRow[] = [
  { kmh: 6.4, met: 6.0, code: "12029" }, // 4 mph
  { kmh: 8.0, met: 8.3, code: "12030" }, // 5 mph
  { kmh: 8.4, met: 9.0, code: "12040" }, // 5.2 mph
  { kmh: 9.7, met: 9.8, code: "12050" }, // 6 mph
  { kmh: 10.8, met: 10.5, code: "12060" }, // 6.7 mph
  { kmh: 11.3, met: 11.0, code: "12070" }, // 7 mph
  { kmh: 12.1, met: 11.5, code: "12080" }, // 7.5 mph
  { kmh: 12.9, met: 11.8, code: "12090" }, // 8 mph
  { kmh: 13.8, met: 12.3, code: "12100" }, // 8.6 mph
  { kmh: 14.5, met: 12.8, code: "12110" }, // 9 mph
  { kmh: 16.1, met: 14.5, code: "12120" }, // 10 mph
  { kmh: 17.7, met: 16.0, code: "12130" }, // 11 mph
  { kmh: 19.3, met: 19.0, code: "12132" }, // 12 mph
  { kmh: 20.9, met: 19.8, code: "12134" }, // 13 mph
  { kmh: 22.5, met: 23.0, code: "12135" }, // 14 mph
];

/** Above this speed the walking rows stop and the running rows apply (7.2 km/h, 4.5 mph). */
export const WALK_RUN_BOUNDARY_KMH = 7.2;

const interpolate = (rows: MetRow[], kmh: number, below: { kmh: number; met: number }) => {
  let previous = below;
  for (const row of rows) {
    if (kmh <= row.kmh) {
      const share = row.kmh === previous.kmh ? 1 : (kmh - previous.kmh) / (row.kmh - previous.kmh);
      return previous.met + share * (row.met - previous.met);
    }
    previous = row;
  }
  // Faster than the table: keep the last value rather than extrapolating
  return rows[rows.length - 1].met;
};

/**
 * MET for a level walk or run at `speedMps`. Linear interpolation between Compendium rows,
 * standing value below 1 km/h, walking rows up to 7.2 km/h, running rows above.
 */
export function metForSpeed(speedMps: number): number {
  if (!Number.isFinite(speedMps) || speedMps <= 0) return STANDING_MET;
  const kmh = speedMps * 3.6;
  if (kmh < 1) return STANDING_MET;
  if (kmh <= WALK_RUN_BOUNDARY_KMH) return interpolate(WALKING, kmh, { kmh: 1, met: STANDING_MET });
  const walkingAtBoundary = interpolate(WALKING, WALK_RUN_BOUNDARY_KMH, { kmh: 1, met: STANDING_MET });
  return interpolate(RUNNING, kmh, { kmh: WALK_RUN_BOUNDARY_KMH, met: walkingAtBoundary });
}

/** Total energy (kcal) for `durationMs` at `met`, rest included. */
export function totalKcal(met: number, weightKg: number, durationMs: number): number {
  if (!(weightKg > 0) || !(durationMs > 0) || !Number.isFinite(met)) return 0;
  return ((met * 3.5 * weightKg) / 200) * (durationMs / 60_000);
}

/** Energy above a conventional rest of 1 MET (kcal) for `durationMs` at `met`. */
export function activeKcal(met: number, weightKg: number, durationMs: number): number {
  return totalKcal(Math.max(met - 1, 0), weightKg, durationMs);
}

/** Active kcal for one interval covered at `distanceM` in `durationMs`. */
export function activeKcalForInterval(distanceM: number, durationMs: number, weightKg: number): number {
  if (!(durationMs > 0)) return 0;
  const speed = Math.max(distanceM, 0) / (durationMs / 1000);
  return activeKcal(metForSpeed(speed), weightKg, durationMs);
}
