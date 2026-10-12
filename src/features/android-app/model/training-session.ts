import type { RunTrackerPhase } from "@/features/running/service/run-tracker";
import type { HiitRun } from "@/features/hiit/model/types";

/**
 * Whether a training session is going on, from the running and HIIT states (ui/use-training-session.ts reads them).
 * Pure: the update message never covers a session's controls (Pause, Finish) with its blocking card.
 */

/**
 * A paused session counts as going on for an hour after its last sign of life, then no more: a HIIT session left paused
 * days ago is restored at every launch, and would otherwise hold a required update off for good.
 */
export const PAUSED_SESSION_MAX_AGE_MS = 60 * 60 * 1000;

/** Within the hour of `now`, on either side (a phone's clock set back puts the sign of life ahead of it). */
function isRecent(lastAliveAt: number | null | undefined, now: number): lastAliveAt is number {
  return typeof lastAliveAt === "number" && Number.isFinite(lastAliveAt) && Math.abs(now - lastAliveAt) < PAUSED_SESSION_MAX_AGE_MS;
}

/**
 * A run being recorded or saved, or paused within the hour (`lastAliveAt`: its last write or GPS fix, wall ms): its
 * screen (Pause, Finish) must stay reachable.
 */
export function isRunInProgress(phase: RunTrackerPhase, lastAliveAt: number | null, now: number): boolean {
  if (phase === "recording" || phase === "finishing") return true;
  return phase === "paused" && isRecent(lastAliveAt, now);
}

/**
 * A HIIT session running, or paused within the hour (`lastAliveAt`: its heartbeat, which a pause stops at the pause
 * time); a finished one only shows its summary.
 */
export function isHiitInProgress(status: HiitRun["status"] | null | undefined, lastAliveAt: number | null | undefined, now: number): boolean {
  if (status === "running") return true;
  return status === "paused" && isRecent(lastAliveAt, now);
}

/** What ui/use-training-session.ts reads from the two stores. */
export interface TrainingSessionSigns {
  runPhase: RunTrackerPhase;
  /** The run's last sign of life (wall ms), null when it has none. */
  runAliveAt: number | null;
  hiitStatus: HiitRun["status"] | null | undefined;
  /** The HIIT session's heartbeat (wall ms). */
  hiitAliveAt: number | null | undefined;
}

/**
 * Whether a session is going on at `now`, and when to look again (`recheckAt`, wall ms): the moment a session paused
 * within the hour stops counting, which no store change announces; null when nothing changes with the time alone.
 */
export function trainingSessionActivity(signs: TrainingSessionSigns, now: number): { active: boolean; recheckAt: number | null } {
  const active =
    isRunInProgress(signs.runPhase, signs.runAliveAt, now) || isHiitInProgress(signs.hiitStatus, signs.hiitAliveAt, now);
  const expiries: number[] = [];
  if (signs.runPhase === "paused" && isRecent(signs.runAliveAt, now)) expiries.push(signs.runAliveAt + PAUSED_SESSION_MAX_AGE_MS);
  if (signs.hiitStatus === "paused" && isRecent(signs.hiitAliveAt, now)) expiries.push(signs.hiitAliveAt + PAUSED_SESSION_MAX_AGE_MS);
  return { active, recheckAt: expiries.length > 0 ? Math.min(...expiries) : null };
}
