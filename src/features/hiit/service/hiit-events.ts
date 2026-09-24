/**
 * Events of the HIIT controller, for the UI (a tiny synchronous emitter; the store holds the state, events say what just
 * happened):
 * - phase: a new interval started and its cue fired (fresh only: after a hidden page or a reload the cues are resynced
 *   silently and no event is sent; a screen reader region can also follow positionAt(...).index);
 * - finished: the run ended (tap, "next" past the last interval, automatic end, or completed after a reload) and its
 *   summary was pushed to the HIIT history; `entry.saveStatus` says whether the workout session was written;
 * - saved: a workout session was written to the local history (at the finish, again for the feeling, or at a retry of
 *   a save that failed): the UI calls the workout sync (useSyncWorkoutSessions().syncSessions) so a signed-in user's
 *   server history gets it;
 * - save_failed: the browser refused the write (storage full or blocked);
 * - history: a history entry changed outside the finish (a pending feeling marked, or acknowledged by the server): a
 *   summary shown from the history reads it again.
 */
import type { PlanInterval } from "../model/types";
import type { HiitHistoryEntry } from "./hiit-storage";

export type HiitEvent =
  | { type: "phase"; index: number; interval: PlanInterval }
  | { type: "finished"; entry: HiitHistoryEntry }
  | { type: "saved"; sessionId: string; reason: "finish" | "rating" | "retry" }
  | { type: "save_failed"; sessionId: string }
  | { type: "history"; sessionId: string };

export type HiitEventListener = (event: HiitEvent) => void;

export interface HiitEvents {
  emit(event: HiitEvent): void;
  subscribe(listener: HiitEventListener): () => void;
}

export function createHiitEvents(): HiitEvents {
  const listeners = new Set<HiitEventListener>();
  return {
    emit(event) {
      for (const listener of [...listeners]) {
        try {
          listener(event);
        } catch {
          // A failing listener (a UI bug) must never stop the timer or the save that emitted the event
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
