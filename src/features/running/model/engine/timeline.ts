/**
 * Wall-clock timeline of a run: start, pauses, finish, and the active time at any instant.
 *
 * - Event times come corrected by the wall clock (wall-clock.ts): they never go backwards. eventTime() still clamps
 *   them to the previous event as a last guard.
 * - activeAt(t) = time since the start minus the paused time before t, clamped to [start, finish]. It is monotonic.
 * - Pauses are stored as intervals; only the last one can be open. An automatic pause may begin in the past
 *   (`data.since`), never before the previous event.
 */
import type { PauseKind } from "../types";

export interface PauseInterval {
  from: number;
  /** null while the pause is still running. */
  to: number | null;
  kind: PauseKind;
}

export interface Timeline {
  /** Records an event at its corrected time, never before the previous event. null if unusable. */
  eventTime(at: number): number | null;
  /** Time of the last event. */
  lastEventAt(): number | null;
  start(at: number): void;
  startAt(): number | null;
  finish(at: number): void;
  finishAt(): number | null;
  openPause(from: number, kind: PauseKind): void;
  /** Closes the running pause at `to` (never before its beginning). */
  closePause(to: number): void;
  /** Turns the running automatic pause into a manual one (a manual pause is never ended automatically). */
  makePauseManual(): void;
  currentPause(): PauseInterval | null;
  pauses(): readonly PauseInterval[];
  /** Active (non paused) time between the start and `t`. `end` caps an open run (now). */
  activeAt(t: number, end?: number): number;
  /** Paused time between the start and `end`. */
  pausedMs(end: number): number;
}

export function createTimeline(): Timeline {
  let startAt: number | null = null;
  let finishAt: number | null = null;
  let lastEventAt: number | null = null;
  const pauses: PauseInterval[] = [];
  /** prefix[i] = total duration of the closed pauses 0..i-1. */
  const prefix: number[] = [0];

  const lastPauseIndexBefore = (t: number) => {
    // Last pause whose beginning is strictly before t (binary search, pauses are chronological)
    let lo = 0;
    let hi = pauses.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (pauses[mid].from < t) {
        found = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return found;
  };

  const pausedBefore = (t: number) => {
    const index = lastPauseIndexBefore(t);
    if (index < 0) return 0;
    const pause = pauses[index];
    const end = pause.to === null ? t : Math.min(t, pause.to);
    return prefix[index] + Math.max(0, end - pause.from);
  };

  return {
    eventTime(at) {
      if (!Number.isFinite(at)) return lastEventAt;
      const time = lastEventAt !== null ? Math.max(at, lastEventAt) : at;
      lastEventAt = time;
      return time;
    },
    lastEventAt: () => lastEventAt,
    start(at) {
      startAt = at;
    },
    startAt: () => startAt,
    finish(at) {
      finishAt = at;
    },
    finishAt: () => finishAt,
    openPause(from, kind) {
      pauses.push({ from, to: null, kind });
    },
    closePause(to) {
      const last = pauses[pauses.length - 1];
      if (!last || last.to !== null) return;
      last.to = Math.max(to, last.from);
      prefix.push(prefix[prefix.length - 1] + (last.to - last.from));
    },
    makePauseManual() {
      const last = pauses[pauses.length - 1];
      if (last && last.to === null) last.kind = "manual";
    },
    currentPause() {
      const last = pauses[pauses.length - 1];
      return last && last.to === null ? last : null;
    },
    pauses: () => pauses,
    activeAt(t, end) {
      if (startAt === null || !Number.isFinite(t)) return 0;
      let limit = finishAt ?? (end !== undefined && Number.isFinite(end) ? end : Number.POSITIVE_INFINITY);
      if (limit < startAt) limit = startAt;
      const clamped = Math.min(Math.max(t, startAt), limit);
      return Math.max(0, clamped - startAt - pausedBefore(clamped));
    },
    pausedMs(end) {
      if (startAt === null) return 0;
      const limit = Math.max(finishAt ?? end, startAt);
      return pausedBefore(limit);
    },
  };
}
