/**
 * Where each lap ended on the trace, for the map markers. A lap boundary is a cumulative counted distance (sum of the
 * lap distances); its position is interpolated between the two track points around it, within one segment (no
 * distance is ever counted across segments, so a boundary always falls inside one). The final lap gets no marker.
 */
import type { Lap, TrackPoint } from "../../model/types";

export interface LapMarkerPosition {
  lat: number;
  lon: number;
  /** 1-based lap number, as shown in the laps table. */
  number: number;
}

export function lapMarkerPositions(track: readonly TrackPoint[], laps: readonly Lap[]): LapMarkerPosition[] {
  if (track.length === 0) return [];
  const markers: LapMarkerPosition[] = [];
  let boundary = track[0].distanceM;
  let cursor = 0;
  laps.forEach((lap, position) => {
    if (!(lap.distanceM >= 0) || !Number.isFinite(lap.distanceM)) return;
    boundary += lap.distanceM;
    if (lap.kind === "final" || !(lap.distanceM > 0)) return;
    while (cursor < track.length && track[cursor].distanceM < boundary - 1e-6) cursor++;
    if (cursor >= track.length) return;
    const after = track[cursor];
    const before = cursor > 0 ? track[cursor - 1] : null;
    if (!before || before.segment !== after.segment || !(after.distanceM > before.distanceM)) {
      markers.push({ lat: after.sLat, lon: after.sLon, number: position + 1 });
      return;
    }
    const ratio = Math.min(1, Math.max(0, (boundary - before.distanceM) / (after.distanceM - before.distanceM)));
    markers.push({
      lat: before.sLat + (after.sLat - before.sLat) * ratio,
      lon: before.sLon + (after.sLon - before.sLon) * ratio,
      number: position + 1,
    });
  });
  return markers.filter((marker) => Number.isFinite(marker.lat) && Number.isFinite(marker.lon));
}
