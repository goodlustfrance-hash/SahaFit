/**
 * Selectors of the live screen and the mini bar on the controller store.
 *
 * The store publishes `now` every 250 ms while a session runs. Each selector returns a primitive that only changes when
 * what it shows changes (the interval index, whole seconds, a per-mille of progress), so a component re-renders once per
 * second or once per interval, not on every tick: zustand compares the returned values. Every value is recomputed from
 * the run's timestamps (planPosition), never counted down, and is never NaN, Infinity or negative.
 */
import { planPosition } from "../../model/session";
import { positionAt } from "../../model/position";
import { formatCountdown, NO_VALUE } from "../../model/format";

import type { HiitState } from "../../service/hiit-controller";
import type { HiitPosition } from "../../model/types";

export type LiveInput = Pick<HiitState, "run" | "plan" | "now">;

/** Absorbs floating point noise, as model/format.ts does (20 000.000000004 ms is 20 s). */
const EPSILON_S = 1e-6;

/** Where the session is now; null without a run. */
export function livePosition(state: LiveInput): HiitPosition | null {
  const { run, plan, now } = state;
  if (!run || !plan) return null;
  return positionAt(plan, planPosition(run, plan, now));
}

/** Seconds left, rounded up like the countdown (19.2 s → 20), 0 for anything that cannot be shown. */
export function ceilSeconds(ms: number): number {
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.max(0, Math.ceil(ms / 1000 - EPSILON_S));
}

/**
 * Text of the big countdown from whole seconds left: below one minute only the seconds ("17", the biggest digits for a
 * glance during an effort), otherwise "m:ss". "—" for a value that cannot be shown.
 */
export function countdownText(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return NO_VALUE;
  const whole = Math.ceil(seconds - EPSILON_S);
  return whole < 60 ? String(whole) : formatCountdown(whole * 1000);
}

/** Index of the current interval (plan.intervals.length once the plan end is reached), -1 without a run. */
export const selectIndex = (state: LiveInput): number => livePosition(state)?.index ?? -1;

/** Milliseconds left in the current interval (ring and countdown); 0 at the end or without a run. */
export const selectRemainingMs = (state: LiveInput): number => {
  const position = livePosition(state);
  return position && !position.done ? position.remainingMs : 0;
};

/** Whole seconds left in the current interval, rounded up. */
export const selectCountdownSeconds = (state: LiveInput): number => ceilSeconds(selectRemainingMs(state));

/** Whole seconds left in the whole session, rounded up. */
export const selectTotalRemainingSeconds = (state: LiveInput): number => ceilSeconds(livePosition(state)?.totalRemainingMs ?? 0);

/** Progress through the plan in per mille (0–1000), from the plan position (not from what was lived). */
export const selectPlanPermille = (state: LiveInput): number => {
  const { run, plan, now } = state;
  if (!run || !plan || !(plan.totalMs > 0)) return 0;
  const ratio = planPosition(run, plan, now) / plan.totalMs;
  return Number.isFinite(ratio) ? Math.min(1000, Math.max(0, Math.floor(ratio * 1000))) : 0;
};

/** Which of `count` guidance steps matches the time spent in an interval (0-based, equal slices, last one kept to the end). */
export function guideStep(elapsedInMs: number, durationMs: number, count: number): number {
  if (!(count > 0) || !(durationMs > 0) || !Number.isFinite(elapsedInMs)) return 0;
  const slice = Math.floor((Math.max(0, elapsedInMs) / durationMs) * count);
  return Math.min(count - 1, Math.max(0, slice));
}

/** Current guidance step of a warm-up or cool-down interval with `count` steps. */
export const selectGuideStep =
  (count: number) =>
  (state: LiveInput): number => {
    const position = livePosition(state);
    if (!position?.interval) return 0;
    return guideStep(position.elapsedInMs, position.interval.durationMs, count);
  };
