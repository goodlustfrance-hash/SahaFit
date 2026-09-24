"use client";

import { useCallback, useEffect, useRef } from "react";

import { getHiitController } from "../service/hiit-controller";
import { createSyncQueue } from "./sync-queue";

import type { HiitEvent } from "../service/hiit-events";

import { useSyncWorkoutSessions } from "@/features/workout-session/model/use-sync-workout-sessions";

/** One queue for the page: every HIIT component asking for a sync shares it (see sync-queue.ts). */
const queue = createSyncQueue();
/** "saved" events already handled: the controller passes the same event object to every listener. */
const handled = new WeakSet<HiitEvent>();

/**
 * Sends the local workout sessions to the signed-in account (useSyncWorkoutSessions) whenever the HIIT controller saved
 * one (finish, feeling, retry of a failed save), and returns a function to ask for a sync explicitly. Mounting it in
 * several components is safe: each event is handled once and syncs never overlap. A guest has nothing to sync (the
 * sessions stay on the device until sign-in, when the app-wide synchronizer sends them).
 */
export function useHiitWorkoutSync(): () => void {
  const { syncSessions } = useSyncWorkoutSessions();
  // The sync function closes over the current auth session: the queue always calls the latest one
  const latest = useRef(syncSessions);
  useEffect(() => {
    latest.current = syncSessions;
  });

  const request = useCallback(() => queue.request(() => latest.current()), []);

  useEffect(
    () =>
      getHiitController().subscribe((event) => {
        if (event.type !== "saved" || handled.has(event)) return;
        handled.add(event);
        request();
      }),
    [request],
  );

  return request;
}
