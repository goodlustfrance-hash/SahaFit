import { liveDistanceOf } from "../model/live-distance";
import { NO_VALUE } from "../model/format";

import type { RunMode, RunSummary } from "../model/types";

const NBSP = "\u00a0";

/**
 * Small display helpers of the running screens that model/format.ts does not cover (labels of presets, accuracy,
 * cadence, step length). Same rules: Latin digits in every locale, "—" for anything that cannot be shown.
 */

const formatters = new Map<string, Intl.NumberFormat>();

function numberFormat(locale: string, maxDigits: number, minDigits = 0): Intl.NumberFormat {
  const key = `${locale}|${minDigits}|${maxDigits}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    const options: Intl.NumberFormatOptions = { maximumFractionDigits: maxDigits, minimumFractionDigits: minDigits, numberingSystem: "latn" };
    try {
      formatter = new Intl.NumberFormat(locale, options);
    } catch {
      formatter = new Intl.NumberFormat("en", options);
    }
    formatters.set(key, formatter);
  }
  return formatter;
}

const showable = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Plain number with at most `maxDigits` decimals ("21,1"), "—" when not showable. */
export function formatNumber(value: number | null | undefined, locale: string, maxDigits = 0, minDigits = 0): string {
  return showable(value) ? numberFormat(locale, maxDigits, minDigits).format(value) : NO_VALUE;
}

/** Label of a target (not of a covered distance, so rounded): "5 km", "42,2 km" (one decimal at most). */
export function formatKmShort(meters: number, locale: string): string {
  return showable(meters) ? `${formatNumber(Math.round(meters / 100) / 10, locale, 1)}${NBSP}km` : NO_VALUE;
}

/** Interval target: "400 m", "1,2 km". */
export function formatTargetDistance(meters: number, locale: string): string {
  if (!showable(meters)) return NO_VALUE;
  return meters < 1000 ? `${formatNumber(meters, locale)}${NBSP}m` : `${formatNumber(meters / 1000, locale, 2)}${NBSP}km`;
}

/** Interval target: "45 s", "1:30", "10:00". */
export function formatTargetTime(seconds: number): string {
  if (!showable(seconds)) return NO_VALUE;
  if (seconds < 60) return `${Math.round(seconds)}${NBSP}s`;
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** GPS accuracy: "±8 m", "—" when unknown. */
export function formatAccuracy(meters: number | null | undefined, locale: string): string {
  return showable(meters) ? `±${formatNumber(Math.round(meters), locale)}${NBSP}m` : NO_VALUE;
}

/** Step length in metres with two decimals: "0,78 m". */
export function formatStepLength(meters: number | null | undefined, locale: string): string {
  return showable(meters) ? `${formatNumber(meters, locale, 2, 2)}${NBSP}m` : NO_VALUE;
}

/** Whole number ("12 345"), "—" when not showable. */
export function formatCount(value: number | null | undefined, locale: string): string {
  return showable(value) ? formatNumber(Math.round(value), locale) : NO_VALUE;
}

/** Why a run shows no distance: a treadmill run without estimate (typed at the end), or a GPS run with no usable fix yet. */
export type UnmeasuredDistanceReason = "treadmill" | "no_gps_fix";

/**
 * Distance to show for a run in progress or unfinished: the live distance, or null ("—") when nothing measured it
 * (distanceSource "none"). A distance that was never measured is not a measured 0 m.
 */
export function shownRunDistance(
  summary: Pick<RunSummary, "distanceM" | "liveDistanceM" | "distanceSource">,
  mode: RunMode | null | undefined,
): { meters: number | null; unmeasured: UnmeasuredDistanceReason | null } {
  if (summary.distanceSource === "none") return { meters: null, unmeasured: mode === "treadmill" ? "treadmill" : "no_gps_fix" };
  return { meters: liveDistanceOf(summary), unmeasured: null };
}
