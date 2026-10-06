"use client";

import { useEffect, useState } from "react";

import { syncWorkoutSessionAction } from "../actions/sync-workout-sessions.action";

import { workoutSessionLocal } from "@/shared/lib/workout-session/workout-session.local";
import { useSession } from "@/features/auth/lib/auth-client";


interface SyncState {
  isSyncing: boolean;
  error: Error | null;
  lastSyncAt: Date | null;
}

const SYNC_INTERVAL = 5 * 60 * 1000; // 5 minutes

export function useSyncWorkoutSessions() {
  const { data: session, isPending: isSessionLoading } = useSession();

  const [syncState, setSyncState] = useState<SyncState>({
    isSyncing: false,
    error: null,
    lastSyncAt: null,
  });

  const syncSessions = async () => {
    if (!session?.user) return;

    setSyncState((prev) => ({ ...prev, isSyncing: true, error: null }));

    try {
      const userId = session.user.id;
      // A workout recorded on this device without an account belongs to the member signed in now: it is marked with
      // their id at once (no network needed), so that it never goes to another account signing in later on a shared
      // device. Another member's workouts are left for them.
      for (const stored of workoutSessionLocal.getAll()) {
        if (stored.userId === "local") workoutSessionLocal.update(stored.id, { userId });
      }
      const localSessions = workoutSessionLocal.getAll().filter((s) => s.status === "completed" && s.userId === userId);

      for (const localSession of localSessions) {
        try {
          const result = await syncWorkoutSessionAction({
            session: {
              ...localSession,
              userId,
              status: "synced",
            },
          });

          if (result && result.serverError) {
            console.log("result:", result);
            throw new Error(result.serverError);
          }

          if (result && result.data) {
            const { data } = result.data;

            if (data) {
              // Only if unchanged since this upload (a feeling given meanwhile is sent by the next pass)
              workoutSessionLocal.markSynced(localSession.id, data.id, localSession);
            }
          }
        } catch (error) {
          console.error(`Failed to sync session ${localSession.id}:`, error);
        }
      }

      workoutSessionLocal.purgeSynced();

      setSyncState((prev) => ({
        ...prev,
        isSyncing: false,
        lastSyncAt: new Date(),
      }));
    } catch (error) {
      console.log("error:", error);
      setSyncState((prev) => ({
        ...prev,
        isSyncing: false,
        error: error as Error,
      }));
    }
  };

  // Sync on login
  useEffect(() => {
    if (!isSessionLoading && session?.user) {
      syncSessions();
    }
  }, [session, isSessionLoading]);

  // Periodic sync
  useEffect(() => {
    if (!session?.user) return;

    const interval = setInterval(syncSessions, SYNC_INTERVAL);
    return () => clearInterval(interval);
  }, [session]);

  return {
    syncSessions,
    ...syncState,
  };
}
