/**
 * Where a plan time falls in the compiled plan, and the targets of the "next" / "previous" controls.
 *
 * An exact boundary belongs to the NEXT interval (at 20 000 ms of a 20 s work, the rest has started), and a plan time at
 * or past the end means the session is done. Invalid or negative inputs are read as 0, so the UI never gets NaN.
 */
import type { CompiledPlan, HiitPosition } from "./types";

/** Seconds into an interval after which "previous" restarts it instead of going back to the previous one. */
export const PREVIOUS_RESTART_THRESHOLD_MS = 2000;

const safePlanMs = (planMs: number) => (Number.isFinite(planMs) && planMs > 0 ? planMs : 0);

/** Index of the last interval starting at or before planMs (binary search; the intervals are sorted and contiguous). */
function indexAt(plan: CompiledPlan, planMs: number): number {
  let low = 0;
  let high = plan.intervals.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (plan.intervals[mid].startMs <= planMs) low = mid;
    else high = mid - 1;
  }
  return low;
}

export function positionAt(plan: CompiledPlan, planMs: number): HiitPosition {
  const t = safePlanMs(planMs);
  if (plan.intervals.length === 0 || t >= plan.totalMs) {
    return { index: plan.intervals.length, interval: null, elapsedInMs: 0, remainingMs: 0, totalRemainingMs: 0, done: true };
  }
  const index = indexAt(plan, t);
  const interval = plan.intervals[index];
  return {
    index,
    interval,
    elapsedInMs: t - interval.startMs,
    remainingMs: interval.startMs + interval.durationMs - t,
    totalRemainingMs: plan.totalMs - t,
    done: false,
  };
}

/** "Next": the start of the next interval, or the end of the plan from the last one (which finishes the session). */
export function nextTargetMs(plan: CompiledPlan, planMs: number): number {
  const position = positionAt(plan, planMs);
  if (position.done || !position.interval) return plan.totalMs;
  return position.interval.startMs + position.interval.durationMs;
}

/**
 * "Previous": restarts the current interval when more than `thresholdMs` into it, otherwise goes back to the start of the
 * previous interval (or stays at 0 on the first one). From the end, it goes back to the start of the last interval.
 */
export function previousTargetMs(plan: CompiledPlan, planMs: number, thresholdMs = PREVIOUS_RESTART_THRESHOLD_MS): number {
  if (plan.intervals.length === 0) return 0;
  const position = positionAt(plan, planMs);
  if (position.done || !position.interval) return plan.intervals[plan.intervals.length - 1].startMs;
  if (position.elapsedInMs > thresholdMs || position.index === 0) return position.interval.startMs;
  return plan.intervals[position.index - 1].startMs;
}
