import { create } from "zustand";

import { getRunTracker } from "./run-tracker";
import { getRunRepository } from "./run-storage";
import { getRunSessionLocks } from "./run-session-lock";

import type { RunSessionHeader } from "../model/types";

/**
 * Unfinished runs found on this device, for the recovery banner and card ("Reprendre", "Terminer avec les données
 * disponibles", "Supprimer").
 *
 * - Runs of the given account plus guest runs (a guest run started before signing in must not be lost); never the
 *   runs of another account.
 * - The run this page is recording is not "unfinished" (it is live), nor is a run another tab holds (Web Lock).
 * - Refreshed by RunBackgroundServices at mount, when the signed-in user changes and whenever local runs change.
 */

export interface RunRecoveryState {
  unfinished: RunSessionHeader[];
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
      const unfinished = [...own, ...guest]
        .filter((header) => header.id !== live && !held.has(header.id))
        .sort((a, b) => b.createdAt - a.createdAt);
      // A slower, older refresh never overwrites a newer one
      if (current !== generation) return;
      set({ unfinished, ownerId, checked: true, storageError: false });
    } catch {
      if (current !== generation) return;
      set({ unfinished: [], ownerId, checked: true, storageError: true });
    }
  },
}));
