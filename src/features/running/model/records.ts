/**
 * Personal records from recorded runs.
 *
 * bestEffort: the fastest window of ACTIVE time covering exactly `distanceM` of counted distance. The track gives the
 * cumulative counted distance and active time of every accepted point; both ends of the window are interpolated
 * linearly between points. A window may span a pause (active time does not advance while paused and no distance is
 * counted across segments) but never a gap: nothing is known about the unobserved part, so no record may rely on it.
 * The optimum of such a window is always reached with its start or its end on a point, so both families of windows
 * are evaluated with two pointers (O(n)).
 *
 * personalRecords: GPS records only come from runs whose distance was measured by GPS (distanceSource "gps"); runs
 * with a manual distance only produce a separate "manual" longest run (no split is known inside them, and none is
 * invented). Runs with `verified: false` are ignored. Ties keep the run given first.
 */
import { RECORD_DISTANCES_M } from "./config";

import type { GapSummary, RunSummary, TrackPoint } from "./types";

export interface BestEffort {
  durationMs: number;
  /** Active time of the beginning of the window within its run. */
  startActiveMs: number;
}

interface Sample {
  d: number;
  a: number;
}

/** Splits the track into runs of consecutive points with no gap between them. */
function gapFreeRuns(track: readonly TrackPoint[], gaps: readonly GapSummary[]): Sample[][] {
  const breaks = new Set<number>();
  for (const gap of gaps) {
    if (!(gap.to > gap.from)) continue;
    // First point after the beginning of the gap
    let lo = 0;
    let hi = track.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (track[mid].t > gap.from) hi = mid;
      else lo = mid + 1;
    }
    for (let p = Math.max(lo, 1); p < track.length && track[p - 1].t < gap.to; p++) breaks.add(p - 1);
  }
  const runs: Sample[][] = [];
  let run: Sample[] = [];
  track.forEach((point, index) => {
    if (Number.isFinite(point.distanceM) && Number.isFinite(point.activeMs)) run.push({ d: point.distanceM, a: point.activeMs });
    if (breaks.has(index)) {
      runs.push(run);
      run = [];
    }
  });
  runs.push(run);
  return runs.filter((samples) => samples.length >= 2);
}

const interpolate = (from: Sample, to: Sample, distance: number) =>
  to.d > from.d ? from.a + ((to.a - from.a) * (distance - from.d)) / (to.d - from.d) : to.a;

function bestInRun(samples: Sample[], distanceM: number): BestEffort | null {
  const n = samples.length;
  if (samples[n - 1].d - samples[0].d < distanceM) return null;
  let best: BestEffort | null = null;
  const consider = (startA: number, endA: number) => {
    const durationMs = endA - startA;
    if (!(durationMs >= 0) || !Number.isFinite(durationMs)) return;
    if (!best || durationMs < best.durationMs) best = { durationMs, startActiveMs: startA };
  };

  // Windows starting on a point (the last one at its distance), end interpolated
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i + 1 < n && samples[i + 1].d <= samples[i].d) continue;
    const target = samples[i].d + distanceM;
    if (j < i) j = i;
    while (j < n && samples[j].d < target) j++;
    if (j >= n) break;
    consider(samples[i].a, j > 0 ? interpolate(samples[j - 1], samples[j], target) : samples[j].a);
  }

  // Windows ending on a point (the first one at its distance), start interpolated
  let i = 0;
  for (let k = 0; k < n; k++) {
    if (k > 0 && samples[k - 1].d >= samples[k].d) continue;
    const target = samples[k].d - distanceM;
    if (target < samples[0].d) continue;
    // Last sample at or before the start distance
    while (i + 1 < n && samples[i + 1].d <= target) i++;
    const startA = i + 1 < n && samples[i + 1].d > target ? interpolate(samples[i], samples[i + 1], target) : samples[i].a;
    consider(startA, samples[k].a);
  }
  return best;
}

/** Fastest active-time window covering exactly `distanceM` of counted distance, or null if none exists. */
export function bestEffort(track: readonly TrackPoint[], gaps: readonly GapSummary[], distanceM: number): BestEffort | null {
  if (!(distanceM > 0) || !Number.isFinite(distanceM)) return null;
  let best: BestEffort | null = null;
  for (const run of gapFreeRuns(track, gaps)) {
    const candidate = bestInRun(run, distanceM);
    if (candidate && (!best || candidate.durationMs < best.durationMs)) best = candidate;
  }
  return best;
}

export type RecordProvenance = "gps" | "manual";

export interface PersonalRecordRun {
  id: string;
  summary: RunSummary;
  track: readonly TrackPoint[];
  gaps: readonly GapSummary[];
  /** false excludes the run from every record (for example a run the user marked as wrong). */
  verified: boolean;
}

export interface LongestRunRecord {
  runId: string;
  distanceM: number;
  /** Time that produced the distance: observed time for GPS, active time for a manual distance. */
  durationMs: number;
  provenance: RecordProvenance;
}

export interface BestEffortRecord {
  runId: string;
  distanceM: number;
  durationMs: number;
  paceSecPerKm: number;
  startActiveMs: number;
  provenance: "gps";
}

export interface PersonalRecords {
  /** Longest run measured by GPS. */
  longest: LongestRunRecord | null;
  /** Best GPS efforts, one per standard distance reached at least once, by increasing distance. */
  bestEfforts: BestEffortRecord[];
  /** Runs with a distance entered by hand (treadmill): kept apart, never mixed with GPS records. */
  manual: { longest: LongestRunRecord | null };
}

export function personalRecords(runs: readonly PersonalRecordRun[]): PersonalRecords {
  let longest: LongestRunRecord | null = null;
  let manualLongest: LongestRunRecord | null = null;
  const efforts = new Map<number, BestEffortRecord>();

  for (const run of runs) {
    if (!run.verified) continue;
    const { summary } = run;
    if (summary.distanceSource === "manual" && summary.distanceM > 0) {
      if (!manualLongest || summary.distanceM > manualLongest.distanceM) {
        manualLongest = { runId: run.id, distanceM: summary.distanceM, durationMs: summary.activeMs, provenance: "manual" };
      }
      continue;
    }
    if (summary.distanceSource !== "gps" || !(summary.distanceM > 0)) continue;
    if (!longest || summary.distanceM > longest.distanceM) {
      longest = { runId: run.id, distanceM: summary.distanceM, durationMs: summary.observedMs, provenance: "gps" };
    }
    for (const distanceM of RECORD_DISTANCES_M) {
      if (summary.distanceM < distanceM) continue;
      const effort = bestEffort(run.track, run.gaps, distanceM);
      if (!effort || !(effort.durationMs > 0)) continue;
      const current = efforts.get(distanceM);
      if (current && current.durationMs <= effort.durationMs) continue;
      efforts.set(distanceM, {
        runId: run.id,
        distanceM,
        durationMs: effort.durationMs,
        paceSecPerKm: effort.durationMs / 1000 / (distanceM / 1000),
        startActiveMs: effort.startActiveMs,
        provenance: "gps",
      });
    }
  }

  const bestEfforts = RECORD_DISTANCES_M.map((distanceM) => efforts.get(distanceM)).filter(
    (effort): effort is BestEffortRecord => effort !== undefined,
  );
  return { longest, bestEfforts, manual: { longest: manualLongest } };
}
