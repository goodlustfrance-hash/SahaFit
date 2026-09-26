/**
 * Without a camera: the pulse felt at the wrist or the neck, one tap per beat. The rate comes from the median time
 * between taps; taps too irregular (a beat missed or tapped twice) give no result.
 */
export const TAP_PULSE = {
  /** Taps asked for (so 11 intervals). */
  taps: 12,
  /** A longer pause starts again (the beat was lost). */
  maxGapMs: 2000,
  /** Share of intervals within 25 % of the median needed for a result. */
  minRegular: 0.7,
} as const;

export type TapResult = { ok: true; bpm: number } | { ok: false; reason: "too_few" | "irregular" | "out_of_range" };

export function bpmFromTaps(times: readonly number[]): TapResult {
  const intervals = times.slice(1).map((time, index) => time - times[index]);
  if (intervals.length < TAP_PULSE.taps - 1) return { ok: false, reason: "too_few" };
  const sorted = [...intervals].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const regular = intervals.filter((interval) => Math.abs(interval - median) <= median * 0.25).length / intervals.length;
  if (regular < TAP_PULSE.minRegular) return { ok: false, reason: "irregular" };
  const bpm = Math.round(60000 / median);
  if (bpm < 30 || bpm > 220) return { ok: false, reason: "out_of_range" };
  return { ok: true, bpm };
}
