/**
 * Summary of a HIIT run, computed only from what was really lived (plan-time segments), never from the plan alone.
 *
 * Each segment is a stretch of plan time done without a seek. A work interval covered by several segments (the user went
 * back and did it again) counts every pass: overlaps are summed, because the effort was really made twice. Each pass over
 * a work interval is one set; a round is completed only when one pass covered the whole work interval.
 */
import { planPosition } from "./session";
import { positionAt } from "./position";

import type { CompiledPlan, HiitRun, HiitSummary, IntervalKind, MoveSetSummary } from "./types";

export interface LivedPass {
  /** Index of the interval in the plan. */
  index: number;
  /** Plan time of that interval lived in this pass. */
  doneMs: number;
}

const emptyPerKind = (): Record<IntervalKind, number> => ({
  prepare: 0,
  warmup: 0,
  work: 0,
  rest: 0,
  block_rest: 0,
  cooldown: 0,
});

/**
 * The plan-time segments lived, in chronological order: the closed ones, then the open one up to `now`. Consecutive
 * segments that touch (a seek to the very same position) are merged, since nothing was skipped or repeated between them.
 */
export function livedSegments(run: HiitRun, plan: CompiledPlan, now: number): Array<{ from: number; to: number }> {
  const segments = run.lived.map((segment) => ({ from: segment.from, to: segment.to }));
  if (run.status !== "finished") {
    const from = Math.min(run.segmentFrom, plan.totalMs);
    const to = planPosition(run, plan, now);
    if (to > from) segments.push({ from, to });
  }
  const merged: Array<{ from: number; to: number }> = [];
  // Whole milliseconds, like the plan: a full pass is then an exact equality, never 19 999.9999 ms of a 20 s work
  const clamp = (ms: number) => Math.round(Math.max(0, Math.min(ms, plan.totalMs)));
  for (const segment of segments) {
    const from = clamp(segment.from);
    const to = clamp(segment.to);
    if (!(to > from)) continue;
    const last = merged[merged.length - 1];
    if (last && last.to === from) last.to = to;
    else merged.push({ from, to });
  }
  return merged;
}

/** Every pass over an interval (the part of one segment inside it), in the order it was lived. */
export function livedPasses(run: HiitRun, plan: CompiledPlan, now: number): LivedPass[] {
  const passes: LivedPass[] = [];
  for (const segment of livedSegments(run, plan, now)) {
    // Binary search for the first interval of the segment, so a long plan with many seeks stays cheap on every tick
    for (let i = positionAt(plan, segment.from).index; i < plan.intervals.length; i++) {
      const interval = plan.intervals[i];
      const end = interval.startMs + interval.durationMs;
      if (interval.startMs >= segment.to) break;
      const doneMs = Math.min(end, segment.to) - Math.max(interval.startMs, segment.from);
      if (doneMs > 0) passes.push({ index: interval.index, doneMs });
    }
  }
  return passes;
}

const nonNegative = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/**
 * Summary of the run at `now` (a finished run ignores `now`):
 * - elapsedMs: start tap → end (pauses included), activeMs: plan time lived without the prepare countdown,
 *   pausedMs: elapsed − every plan time lived (prepare included, since it ran on the clock too);
 * - effortMs: work lived (sum of passes), restMs: rest + block rest;
 * - roundsCompleted: work intervals covered in full by one pass; completedPlan: every planned round completed;
 * - perMove: moves in the order they were first lived, one set per pass over a work interval.
 */
export function summarizeRun(run: HiitRun, plan: CompiledPlan, now: number): HiitSummary {
  const perKind = emptyPerKind();
  const fullRounds = new Set<number>();
  const perMove = new Map<string, { move: string; effortMs: number; sets: MoveSetSummary[] }>();

  for (const pass of livedPasses(run, plan, now)) {
    const interval = plan.intervals[pass.index];
    perKind[interval.kind] += pass.doneMs;
    if (interval.kind !== "work") continue;
    if (pass.doneMs === interval.durationMs) fullRounds.add(interval.index);
    if (interval.move === null) continue;
    const entry = perMove.get(interval.move) ?? { move: interval.move, effortMs: 0, sets: [] };
    entry.effortMs += pass.doneMs;
    entry.sets.push({ plannedMs: interval.durationMs, doneMs: pass.doneMs });
    perMove.set(interval.move, entry);
  }

  const livedMs = Object.values(perKind).reduce((sum, value) => sum + value, 0);
  const endAt = run.endedAt ?? now;
  const elapsedMs = nonNegative(endAt - run.startedAt);
  const roundsCompleted = fullRounds.size;

  return {
    elapsedMs,
    activeMs: nonNegative(livedMs - perKind.prepare),
    pausedMs: nonNegative(elapsedMs - livedMs),
    effortMs: perKind.work,
    restMs: perKind.rest + perKind.block_rest,
    warmupMs: perKind.warmup,
    cooldownMs: perKind.cooldown,
    roundsCompleted,
    roundsPlanned: plan.plannedRounds,
    completedPlan: plan.plannedRounds > 0 && roundsCompleted === plan.plannedRounds,
    perMove: [...perMove.values()],
    perKind,
  };
}
