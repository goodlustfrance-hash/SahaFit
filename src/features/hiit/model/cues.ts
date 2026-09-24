/**
 * Which audio / voice / vibration cues to fire between two ticks of the timer, with no burst of stale cues.
 *
 * Every cue has an instant in plan time: the start of each interval (phase), the 3-2-1 pips before each interval end
 * (countdown) and the end of the plan (finished). A tick fires the cues whose instant was crossed since the marker, but
 * only those less than `graceMs` old: after a hidden page, a throttled timer or a seek, older cues are marked done
 * silently instead of being played all at once. Pass the UNCAPPED plan position (`rawPlanPosition`): past the end the
 * capped value would make the last pips look fresh.
 */
import type { CompiledPlan, PlanInterval } from "./types";

/** A cue older than this (plan time since its instant) is skipped silently. */
export const CUE_GRACE_MS = 1500;
/** Seconds left at which a pip sounds before every interval change. */
export const COUNTDOWN_SECONDS = [3, 2, 1] as const;

export type Cue =
  /** Start of interval `index` (its kind, move, round and block are on `interval`). */
  | { type: "phase"; atMs: number; index: number; interval: PlanInterval }
  /** Pip `secondsLeft` seconds before the end of interval `index`. */
  | { type: "countdown"; atMs: number; index: number; secondsLeft: (typeof COUNTDOWN_SECONDS)[number] }
  /** End of the plan. */
  | { type: "finished"; atMs: number };

/** Position in the cue schedule of a plan: the cues before it are done. Recompute it (silentMarker) when the plan changes. */
export type CueMarker = number;
export const INITIAL_CUE_MARKER: CueMarker = 0;

const schedules = new WeakMap<CompiledPlan, readonly Cue[]>();

/**
 * Every cue of the plan, sorted by instant (cached per plan object). Also the list of boundaries the audio service
 * schedules ahead on the audio clock. Pips are only placed strictly inside their interval.
 */
export function cueSchedule(plan: CompiledPlan): readonly Cue[] {
  const cached = schedules.get(plan);
  if (cached) return cached;
  const cues: Cue[] = [];
  for (const interval of plan.intervals) {
    const endMs = interval.startMs + interval.durationMs;
    cues.push({ type: "phase", atMs: interval.startMs, index: interval.index, interval });
    for (const secondsLeft of COUNTDOWN_SECONDS) {
      const atMs = endMs - secondsLeft * 1000;
      if (atMs > interval.startMs) cues.push({ type: "countdown", atMs, index: interval.index, secondsLeft });
    }
  }
  if (plan.intervals.length > 0) cues.push({ type: "finished", atMs: plan.totalMs });
  schedules.set(plan, cues);
  return cues;
}

/** First cue at or after planMs (binary search): a cue exactly at planMs stays pending, so it still fires. */
function firstAtOrAfter(schedule: readonly Cue[], planMs: number): number {
  let low = 0;
  let high = schedule.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (schedule[mid].atMs < planMs) low = mid + 1;
    else high = mid;
  }
  return low;
}

/**
 * Marker that treats every cue before planMs as done without firing it: after a recovery or a seek. A cue exactly at
 * planMs (the start of the interval a seek jumped to) still fires on the next call.
 */
export function silentMarker(plan: CompiledPlan, planMs: number): CueMarker {
  const schedule = cueSchedule(plan);
  return Number.isFinite(planMs) ? firstAtOrAfter(schedule, planMs) : 0;
}

const validMarker = (marker: unknown, length: number): marker is CueMarker =>
  typeof marker === "number" && Number.isInteger(marker) && marker >= 0 && marker <= length;

/**
 * Cues to fire now, given the previous tick ({ planMs, marker }) and the current plan position. Cues crossed since the
 * marker fire only when less than `graceMs` old; older ones are consumed silently. A position that went back (seek
 * backwards, clock set back) or an invalid marker resyncs silently first (`silentMarker`).
 */
export function nextCues(
  plan: CompiledPlan,
  prev: { planMs: number; marker: CueMarker },
  planMs: number,
  graceMs: number = CUE_GRACE_MS,
): { cues: Cue[]; marker: CueMarker } {
  const schedule = cueSchedule(plan);
  const grace = Number.isFinite(graceMs) && graceMs >= 0 ? graceMs : CUE_GRACE_MS;
  if (!Number.isFinite(planMs)) return { cues: [], marker: validMarker(prev.marker, schedule.length) ? prev.marker : 0 };

  let marker = prev.marker;
  // A previous position that is not a number means "no previous tick": the marker alone says what is done
  const movedBack = Number.isFinite(prev.planMs) && planMs < prev.planMs;
  if (!validMarker(marker, schedule.length) || movedBack || (marker > 0 && schedule[marker - 1].atMs > planMs)) {
    marker = silentMarker(plan, planMs);
  }

  const cues: Cue[] = [];
  while (marker < schedule.length && schedule[marker].atMs <= planMs) {
    const cue = schedule[marker];
    if (planMs - cue.atMs < grace) cues.push(cue);
    marker++;
  }
  return { cues, marker };
}
