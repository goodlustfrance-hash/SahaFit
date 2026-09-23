import { create } from "zustand";

import { getRunTracker } from "./run-tracker";
import { getRunRepository } from "./run-storage";
import { getRunSessionLocks, partitionUnfinished } from "./run-session-lock";

import type { RunSessionHeader } from "../model/types";

/**
 * Unfinished runs found on this device, for the recovery banner and card ("Reprendre", "Terminer avec les données
 * disponibles", "Supprimer"), and runs being recorded in another tab or window of this browser.
 *
 * - Runs of the given account plus guest runs (a guest run started before signing in must not be lost); never the
 *   runs of another account.
 * - The run this page is recording is in neither list (it is live).
 * - A run whose Web Lock another tab or window holds is being recorded there: it is not offered for recovery (that
 *   tab owns it) but listed in `heldElsewhere`, so that the page says "course en cours dans un autre onglet" instead
 *   of offering a new start (the tracker refuses one meanwhile: RunTrackerError "run_active_elsewhere").
 * - Refreshed by RunBackgroundServices at mount, when the owner changes, whenever local runs change (here or in
 *   another tab), when the page becomes visible, and every few seconds while `heldElsewhere` is not empty (a tab
 *   that is closed releases its lock without telling anyone).
 */

export interface RunRecoveryState {
  unfinished: RunSessionHeader[];
  /** Unfinished runs of the owner (or guest runs) that another tab or window of this browser is recording. */
  heldElsewhere: RunSessionHeader[];
  /** Owner of the last refresh (undefined before the first one). */
  ownerId: string | null | undefined;
  /** False until the first refresh completed. */
  checked: boolean;
  /** The local storage could not be read (private browsing, storage blocked...). */
  storageError: boolean;
  refresh(ownerId: string | null): Promise<void>;
}

let generation = 0;

export const useRunRecoveryStore = create<RunRecoveryState>((set) => ({
  unfinished: [],
  heldElsewhere: [],
  ownerId: undefined,
  checked: false,
  storageError: false,

  async refresh(ownerId) {
    const current = ++generation;
    try {
      const repository = getRunRepository();
      const [own, guest, held] = await Promise.all([
        repository.findUnfinished(ownerId),
        ownerId === null ? Promise.resolve([] as RunSessionHeader[]) : repository.findUnfinished(null),
        getRunSessionLocks().held(),
      ]);
      const snapshot = getRunTracker().getSnapshot();
      const live = snapshot.phase !== "idle" && snapshot.phase !== "finished" ? snapshot.sessionId : null;
      const { unfinished, heldElsewhere } = partitionUnfinished([...own, ...guest], held, live);
      // A slower, older refresh never overwrites a newer one
      if (current !== generation) return;
      set({ unfinished, heldElsewhere, ownerId, checked: true, storageError: false });
    } catch {
      if (current !== generation) return;
      set({ unfinished: [], heldElsewhere: [], ownerId, checked: true, storageError: true });
    }
  },
}));
