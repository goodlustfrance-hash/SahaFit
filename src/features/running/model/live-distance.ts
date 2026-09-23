import type { RunSummary } from "./types";

/**
 * Distance to show and to measure progress with during a run: the live distance of the summary (the counted distance
 * plus the metres run since the last committed chord), never below the counted distance; the counted distance for a
 * summary computed before run-engine-2 (no live value).
 */
export function liveDistanceOf(summary: Pick<RunSummary, "distanceM" | "liveDistanceM">): number {
  const live = summary.liveDistanceM;
  return typeof live === "number" && Number.isFinite(live) ? Math.max(live, summary.distanceM) : summary.distanceM;
}
