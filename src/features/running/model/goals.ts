import { DISTANCE_EPSILON_M } from "./intervals";

import type { RunGoal } from "./types";

/**
 * Progress towards the goal chosen before the run. A distance goal is measured on the live distance of the engine
 * summary (liveDistanceM: the counted distance plus the metres run since the last committed chord, so that a goal is
 * reached when the runner reaches it, not up to a chord later), else on the counted distance; a duration goal on the
 * active time (pauses excluded).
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
export function goalProgress(
  goal: RunGoal | null,
  summary: { distanceM: number; activeMs: number; liveDistanceM?: number },
): GoalProgress | null {
  if (!goal) return null;
  const target = goal.type === "distance" ? goal.meters : goal.ms;
  if (!Number.isFinite(target) || target <= 0) return null;
  const distance = typeof summary.liveDistanceM === "number" && Number.isFinite(summary.liveDistanceM) ? Math.max(summary.liveDistanceM, summary.distanceM) : summary.distanceM;
  const done = nonNegative(goal.type === "distance" ? distance : summary.activeMs);
  return {
    ratio: Math.min(done / target, 1),
    remaining: Math.max(target - done, 0),
    // Distances are known to the centimetre (rounding): 399.999… m reaches a 400 m goal
    reached: goal.type === "distance" ? done >= target - DISTANCE_EPSILON_M : done >= target,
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
