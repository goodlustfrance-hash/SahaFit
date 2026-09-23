/**
 * Laps, computed from the trace (cumulative counted distance and active time of every accepted point).
 *
 * - Automatic laps every `autoLapMeters` of counted distance since the previous lap (a manual lap restarts the
 *   count). The crossing time is interpolated linearly between the two points around the boundary, inside one
 *   segment only (distance never grows across segments), so a lap gets its exact share of distance and time.
 * - Manual laps split at the event: active time of the event, counted distance interpolated at that instant between
 *   the points around it (engine/summary.ts), so that the distance and the time of the lap cover the same interval.
 * - Once the run is finished, a "final" lap takes the remainder if it has any distance or time.
 * - A lap is incomplete when unobserved active time (a gap) overlaps it, and the final lap is always incomplete.
 */
import type { Lap, TrackPoint } from "../types";

export interface LapMark {
  /** Active time of the lap event. */
  activeMs: number;
  /** Counted distance at the event (interpolated between the points around it). */
  distanceM: number;
  /** Number of track points at that moment (the lap lies between points pointCount-1 and pointCount). */
  pointCount: number;
}

export interface LapInput {
  track: readonly TrackPoint[];
  manual: readonly LapMark[];
  autoLapMeters: number | null;
  totalDistanceM: number;
  activeMs: number;
  finished: boolean;
  /** Unobserved periods as [start, end] in active time. */
  gaps: ReadonlyArray<readonly [number, number]>;
  /**
   * False when the distance is only known for the whole run (treadmill): laps then carry no distance, except a single
   * final lap that covers the whole run.
   */
  perLapDistance: boolean;
}

export function paceSecPerKm(durationMs: number, distanceM: number): number | null {
  if (!(distanceM >= 1) || !(durationMs >= 0) || !Number.isFinite(durationMs) || !Number.isFinite(distanceM)) return null;
  return durationMs / 1000 / (distanceM / 1000);
}

export function computeLaps(input: LapInput): Lap[] {
  const laps: Lap[] = [];
  const auto = input.autoLapMeters !== null && input.autoLapMeters > 0 && Number.isFinite(input.autoLapMeters) ? input.autoLapMeters : null;
  let startActive = 0;
  let startDistance = 0;
  let nextAuto = auto ?? Number.POSITIVE_INFINITY;

  const containsGap = (from: number, to: number) => input.gaps.some(([gapFrom, gapTo]) => gapTo > gapFrom && gapFrom < to && gapTo > from);

  const close = (endActive: number, endDistance: number, kind: Lap["kind"]) => {
    // Never beyond the active time of the run (a point stamped after the finish, a clock correction...)
    const end = Math.max(Math.min(endActive, input.activeMs), startActive);
    const distance = Math.max(0, endDistance - startDistance);
    laps.push({
      index: laps.length,
      kind,
      startActiveMs: startActive,
      endActiveMs: end,
      durationMs: end - startActive,
      distanceM: distance,
      paceSecPerKm: paceSecPerKm(end - startActive, distance),
      complete: kind !== "final" && !containsGap(startActive, end),
    });
    startActive = end;
    startDistance = Math.max(startDistance, endDistance);
    nextAuto = auto !== null ? startDistance + auto : Number.POSITIVE_INFINITY;
  };

  const { track, manual } = input;
  let m = 0;
  for (let i = 0; i < track.length; i++) {
    while (m < manual.length && manual[m].pointCount <= i) {
      close(manual[m].activeMs, manual[m].distanceM, "manual");
      m++;
    }
    const point = track[i];
    const previous = i > 0 ? track[i - 1] : null;
    if (!previous || previous.segment !== point.segment || !(point.distanceM > previous.distanceM)) continue;
    while (nextAuto <= point.distanceM) {
      const share = (nextAuto - previous.distanceM) / (point.distanceM - previous.distanceM);
      const crossing = previous.activeMs + Math.min(1, Math.max(0, share)) * (point.activeMs - previous.activeMs);
      close(crossing, nextAuto, "auto");
    }
  }
  for (; m < manual.length; m++) close(manual[m].activeMs, manual[m].distanceM, "manual");

  if (input.finished) {
    const remainingDistance = input.totalDistanceM - startDistance;
    const remainingTime = input.activeMs - startActive;
    if (remainingDistance > 0 || remainingTime > 0) close(input.activeMs, input.totalDistanceM, "final");
  }

  if (!input.perLapDistance) {
    const whole = laps.length === 1 && laps[0].kind === "final";
    return laps.map((lap) => {
      const distanceM = whole ? input.totalDistanceM : 0;
      return { ...lap, distanceM, paceSecPerKm: paceSecPerKm(lap.durationMs, distanceM) };
    });
  }
  return laps;
}
