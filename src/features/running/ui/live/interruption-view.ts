import type { LiveInterruption } from "../../service/run-tracker";

/**
 * What the interruption banner (and the black screen) says about a background interruption: its duration, from the
 * gap once the GPS is back (the time between the last position before and the first one after), else the time the
 * page was hidden; and the straight line between those two positions, which is never counted.
 */
export interface InterruptionView {
  durationMs: number;
  distance: { kind: "measuring" } | { kind: "straight_line"; meters: number } | { kind: "unknown" };
}

export function interruptionView(interruption: LiveInterruption): InterruptionView {
  const hiddenMs = Math.max(0, interruption.returnedAt - interruption.hiddenAt);
  if (!interruption.measured) return { durationMs: hiddenMs, distance: { kind: "measuring" } };
  const durationMs = interruption.gapMs !== null && Number.isFinite(interruption.gapMs) ? Math.max(0, interruption.gapMs) : hiddenMs;
  const meters = interruption.straightLineM;
  return {
    durationMs,
    distance: meters !== null && Number.isFinite(meters) && meters >= 0 ? { kind: "straight_line", meters } : { kind: "unknown" },
  };
}
