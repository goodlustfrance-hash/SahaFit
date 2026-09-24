/**
 * Display formatting of HIIT times. Display only: the model keeps milliseconds, rounding happens here.
 *
 * A countdown is rounded UP to the second (19.2 s left shows "0:20", and "0:00" only at the very end), like every
 * interval timer, so the number never reaches 0 while time is left. Elapsed times are truncated, like a stopwatch.
 * A value that cannot be shown (null, NaN, Infinity, negative) is "—", never "NaN" or a made-up number.
 */
import { NO_VALUE } from "@/features/running/model/format";

export { NO_VALUE };

/** Absorbs floating point noise such as 20 000.000000004 ms that stands for exactly 20 s. */
const EPSILON_S = 1e-6;

const isShowable = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const pad2 = (value: number) => String(value).padStart(2, "0");

/** "m:ss" below one hour, "h:mm:ss" from one hour. */
function clockText(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0 ? `${hours}:${pad2(minutes)}:${pad2(seconds)}` : `${minutes}:${pad2(seconds)}`;
}

/** Time left, rounded up to the second: 19 200 ms → "0:20", 0 → "0:00", 3 723 000 ms → "1:02:03". */
export function formatCountdown(ms: number | null | undefined): string {
  if (!isShowable(ms)) return NO_VALUE;
  return clockText(Math.max(0, Math.ceil(ms / 1000 - EPSILON_S)));
}

/** Elapsed or planned time, truncated to the second: 59 999 ms → "0:59", 3 600 000 ms → "1:00:00". */
export function formatClock(ms: number | null | undefined): string {
  if (!isShowable(ms)) return NO_VALUE;
  return clockText(Math.floor(ms / 1000 + EPSILON_S));
}
