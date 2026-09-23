"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { getRunTracker } from "./run-tracker";
import { ensureRunUploadsQueued, requestRunSync, setRunSyncUser } from "./run-sync-service";
import { useRunRecoveryStore } from "./run-recovery-store";
import { RUNNING_QUERY_KEY } from "./run-history-service";
import { subscribeRunDataChanged } from "./run-events";

import { useSession } from "@/features/auth/lib/auth-client";

/**
 * Background services of the running module, mounted ONCE in the root layout (renders nothing):
 * - uploads finished runs: at mount, when the signed-in user changes, when the network comes back, when the page
 *   becomes visible, after a finish (tracker) and when the next op is due (timer in run-sync-service);
 * - keeps useRunRecoveryStore up to date (unfinished runs of the current owner) for the recovery banner;
 * - refreshes the running queries when local runs change (finish, recovery, sync results).
 * It never starts a sensor: recording is only started by the runner.
 */
export function RunBackgroundServices() {
  const { data, isPending } = useSession();
  const queryClient = useQueryClient();
  const userId = isPending ? undefined : (data?.user?.id ?? null);
  const ownerRef = useRef<string | null | undefined>(undefined);

  // Signed-in user: sync identity, safety net for runs never queued, first round, recovery check
  useEffect(() => {
    if (userId === undefined) return;
    ownerRef.current = userId;
    setRunSyncUser(userId);
    void useRunRecoveryStore.getState().refresh(userId);
    if (userId) void ensureRunUploadsQueued(userId).finally(() => requestRunSync());
  }, [userId]);

  // Network back, page visible again: try the pending uploads
  useEffect(() => {
    const onOnline = () => requestRunSync();
    const onVisibility = () => {
      if (document.visibilityState === "visible") requestRunSync();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Local runs changed (finish, recovery, deletion, sync round): banner and lists follow
  useEffect(() => {
    let lastLive: string | null = null;
    const refreshRecovery = () => {
      const owner = ownerRef.current;
      if (owner !== undefined) void useRunRecoveryStore.getState().refresh(owner);
    };
    const stopData = subscribeRunDataChanged(() => {
      refreshRecovery();
      void queryClient.invalidateQueries({ queryKey: RUNNING_QUERY_KEY });
    });
    // The live run never appears as "unfinished": refresh when it starts or ends in this page
    const tracker = getRunTracker();
    const stopTracker = tracker.subscribe(() => {
      const snapshot = tracker.getSnapshot();
      const live = snapshot.phase !== "idle" && snapshot.phase !== "finished" ? snapshot.sessionId : null;
      if (live === lastLive) return;
      lastLive = live;
      refreshRecovery();
    });
    return () => {
      stopData();
      stopTracker();
    };
  }, [queryClient]);

  return null;
}
