import type { RunGoal } from "./types";

/**
 * Progress towards the goal chosen before the run. A distance goal is measured on the counted distance, a duration
 * goal on the active time (pauses excluded), both taken from the engine summary.
 */

export interface GoalProgress {
  /** Share of the goal done, between 0 and 1 (1 once reached). */
  ratio: number;
  /** What is left, in the unit of the goal: metres for a distance goal, milliseconds for a duration goal. */
  remaining: number;
  reached: boolean;
}

/** Announced marks, in percent. */
export type GoalMilestone = 25 | 50 | 75 | 100;

const MILESTONES: readonly GoalMilestone[] = [25, 50, 75, 100];

const nonNegative = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/** null when there is no goal or when its target is not a positive finite number. */
export function goalProgress(goal: RunGoal | null, summary: { distanceM: number; activeMs: number }): GoalProgress | null {
  if (!goal) return null;
  const target = goal.type === "distance" ? goal.meters : goal.ms;
  if (!Number.isFinite(target) || target <= 0) return null;
  const done = nonNegative(goal.type === "distance" ? summary.distanceM : summary.activeMs);
  return {
    ratio: Math.min(done / target, 1),
    remaining: Math.max(target - done, 0),
    reached: done >= target,
  };
}

/**
 * Marks crossed between two evaluations. When several are crossed at once (the app was in the background), only the
 * last one is returned: the runner hears where they are, not a burst of stale announcements. A null previous ratio
 * (first evaluation, for instance after a recovery) announces nothing.
 */
export function goalMilestones(prevRatio: number | null, ratio: number): GoalMilestone[] {
  if (prevRatio === null || !Number.isFinite(prevRatio) || !Number.isFinite(ratio)) return [];
  const crossed = MILESTONES.filter((mark) => prevRatio < mark / 100 && ratio >= mark / 100);
  return crossed.length > 0 ? [crossed[crossed.length - 1]] : [];
}
