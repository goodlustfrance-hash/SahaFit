/**
 * Active-time clock of a HIIT session, based on wall-clock timestamps (Date.now()).
 *
 * The timer never decrements a counter: a hidden or throttled page gets fewer ticks, and a counter would then stretch
 * every interval. Here the active time is always recomputed from timestamps, so the next tick shows the exact value.
 * A clock set back (now < runningSince) never produces negative or decreasing-below-accumulated time; `foldClock`
 * re-anchors it so the time keeps running from there.
 */
import type { ClockState } from "./types";

const safeMs = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/** A running clock started at `now`. */
export function startClock(now: number): ClockState {
  return { accumulatedMs: 0, runningSince: Number.isFinite(now) ? now : null };
}

export const isClockRunning = (clock: ClockState) => clock.runningSince !== null;

/** accumulatedMs + max(0, now − runningSince): never negative, even when the device clock was set back. */
export function activeElapsed(clock: ClockState, now: number): number {
  const accumulated = safeMs(clock.accumulatedMs);
  if (clock.runningSince === null || !Number.isFinite(clock.runningSince) || !Number.isFinite(now)) return accumulated;
  return accumulated + Math.max(0, now - clock.runningSince);
}

/** Stops the clock at `now` (no-op when already paused). */
export function pauseClock(clock: ClockState, now: number): ClockState {
  if (clock.runningSince === null || !Number.isFinite(now)) return clock;
  return { accumulatedMs: activeElapsed(clock, now), runningSince: null };
}

/** Starts the clock again at `now` (no-op when already running). */
export function resumeClock(clock: ClockState, now: number): ClockState {
  if (clock.runningSince !== null || !Number.isFinite(now)) return clock;
  return { accumulatedMs: safeMs(clock.accumulatedMs), runningSince: now };
}

/**
 * Moves the running time into accumulatedMs and re-anchors the clock at `now`. The active time is unchanged, but a later
 * set-back of the device clock can then only lose the time since this fold (and a set-back that already happened stops
 * freezing the clock until the wall time catches up). No-op on a paused clock.
 */
export function foldClock(clock: ClockState, now: number): ClockState {
  if (clock.runningSince === null || !Number.isFinite(now)) return clock;
  return { accumulatedMs: activeElapsed(clock, now), runningSince: now };
}
