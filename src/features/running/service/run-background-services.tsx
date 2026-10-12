"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useRunningOwner } from "./use-running-owner";
import { onSessionCheckRequest } from "./session-check";
import { confirmedSessionUser, sessionRetryDue } from "./running-owner";
import { getRunTracker, setRunTrackerOwner } from "./run-tracker";
import { ensureRunUploadsQueued, requestRunSync, setRunSyncUser } from "./run-sync-service";
import { getRunRepository } from "./run-storage";
import { useRunRecoveryStore } from "./run-recovery-store";
import { RUNNING_QUERY_KEY } from "./run-history-service";
import { notifyRunDataChanged, subscribeOtherTabsRunsChanged, subscribeRunDataChanged } from "./run-events";
import { scrubLocalWeightIfConsentWithdrawn } from "./local-weight-scrub";

import { NotificationNavigation } from "@/features/push/ui/notification-navigation";
import { getFitnessProfileAction } from "@/features/fitness-profile/model/fitness-profile.action";
import { useSession } from "@/features/auth/lib/auth-client";

/**
 * Background services of the running module, mounted ONCE in the root layout (renders nothing of its own):
 * - uploads finished runs: at mount, when the signed-in user changes, when the network comes back, when the page
 *   becomes visible, after a finish (tracker) and when the next op is due (timer in run-sync-service). Only for an
 *   account the session request confirmed (a failed or pending session never changes the sync account);
 * - fetches the session again when it failed (opened offline, 5xx, 429): when the network comes back, when the page
 *   becomes visible, every SESSION_RETRY_TIMER_MS while visible, and when a running request was refused because of
 *   the account (requestSessionCheck, 401/409). BetterAuth never does it by itself;
 * - gives the tracker the owner the page resolves (a run started after a sign-out or a sign-in belongs to it);
 * - keeps useRunRecoveryStore up to date (unfinished runs of the current owner, runs recording in another tab) for
 *   the recovery banner: at mount, when the owner changes, when local runs change here or in another tab, when the
 *   page becomes visible, and every HELD_ELSEWHERE_POLL_MS while another tab records;
 * - health-data consent withdrawn: removes the weight kept in this device's runs (local-weight-scrub.ts);
 * - refreshes the running queries when local runs change (finish, recovery, sync results);
 * - mounts NotificationNavigation (push): a tapped notification moves an open window with the router, never by
 *   loading the page again, and leaves a run recording here on its screen (a link instead).
 * It never starts a sensor: recording is only started by the runner.
 */

/** Slow retry while the session stays failed and the page is visible (a 5xx at load, then a long run on screen). */
const SESSION_RETRY_TIMER_MS = 2 * 60_000;
/** While a run records in another tab: a closed tab releases its lock without telling anyone. */
const HELD_ELSEWHERE_POLL_MS = 5_000;

/** Accounts whose device weights were checked against the consent in this page (once per page is enough). */
const consentChecked = new Set<string>();

const readConsent = async (): Promise<boolean | null> => {
  const result = await getFitnessProfileAction();
  return result?.data ? result.data.healthDataConsent === true : null;
};

export function RunBackgroundServices() {
  const { data, isPending, error, refetch } = useSession();
  const owner = useRunningOwner();
  const queryClient = useQueryClient();
  const sessionFailed = Boolean(error);
  // Uploads only ever use the account confirmed by the server session: never a failed or pending one
  const userId = confirmedSessionUser({ isPending, failed: sessionFailed, userId: data?.user?.id ?? null });
  const ownerRef = useRef<string | null | undefined>(undefined);
  const sessionRef = useRef({ failed: sessionFailed, refetch, lastRefetchAt: 0 });
  const heldElsewhere = useRunRecoveryStore((state) => state.heldElsewhere.length);

  useEffect(() => {
    sessionRef.current.failed = sessionFailed;
    sessionRef.current.refetch = refetch;
  }, [sessionFailed, refetch]);

  // Signed-in user: sync identity, safety net for runs never queued, first round
  useEffect(() => {
    if (userId === undefined) return;
    setRunSyncUser(userId);
    if (userId) void ensureRunUploadsQueued(userId).finally(() => requestRunSync());
  }, [userId]);

  // Health-data consent withdrawn (here or on another device): the weight copies of this device go too
  useEffect(() => {
    if (!userId || consentChecked.has(userId)) return;
    consentChecked.add(userId);
    const deps = { repository: getRunRepository(), readConsent, now: () => Date.now() };
    void scrubLocalWeightIfConsentWithdrawn(deps, userId).then((changed) => {
      if (changed > 0) notifyRunDataChanged();
    });
  }, [userId]);

  // Owner of the local runs, also offline (last account of the device, or guest): tracker and recovery check
  useEffect(() => {
    setRunTrackerOwner(owner.known ? owner.ownerId : undefined);
    if (!owner.known) return;
    ownerRef.current = owner.ownerId;
    void useRunRecoveryStore.getState().refresh(owner.ownerId);
  }, [owner.known, owner.ownerId]);

  // A failed session is not an answer: ask again when it may succeed
  useEffect(() => {
    const retry = (force: boolean) => {
      const now = Date.now();
      const online = typeof navigator === "undefined" || navigator.onLine !== false;
      if (!sessionRetryDue({ online, now, lastRetryAt: sessionRef.current.lastRefetchAt, force })) return;
      sessionRef.current.lastRefetchAt = now;
      sessionRef.current.refetch();
    };
    const onOnline = () => {
      if (sessionRef.current.failed) retry(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible" && sessionRef.current.failed) retry(false);
    };
    const timer = window.setInterval(() => {
      if (sessionRef.current.failed && document.visibilityState === "visible") retry(false);
    }, SESSION_RETRY_TIMER_MS);
    // A running request refused because of the account (401/409): the page's session is stale
    const stopCheck = onSessionCheckRequest(() => retry(false));
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      stopCheck();
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Network back, page visible again: try the pending uploads, look at the runs of the other tabs again
  useEffect(() => {
    const onOnline = () => requestRunSync();
    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      requestRunSync();
      refreshRecovery(ownerRef.current);
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Another tab records: notice when it stops (finished, or the tab was closed)
  useEffect(() => {
    if (heldElsewhere === 0) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshRecovery(ownerRef.current);
    }, HELD_ELSEWHERE_POLL_MS);
    return () => window.clearInterval(timer);
  }, [heldElsewhere]);

  // Local runs changed (finish, recovery, deletion, sync round), here or in another tab: banner and lists follow
  useEffect(() => {
    let lastLive: string | null = null;
    const onChange = () => {
      refreshRecovery(ownerRef.current);
      void queryClient.invalidateQueries({ queryKey: RUNNING_QUERY_KEY });
    };
    const stopData = subscribeRunDataChanged(onChange);
    const stopOtherTabs = subscribeOtherTabsRunsChanged(onChange);
    // The live run never appears as "unfinished": refresh when it starts or ends in this page
    const tracker = getRunTracker();
    const stopTracker = tracker.subscribe(() => {
      const snapshot = tracker.getSnapshot();
      const live = snapshot.phase !== "idle" && snapshot.phase !== "finished" ? snapshot.sessionId : null;
      if (live === lastLive) return;
      lastLive = live;
      refreshRecovery(ownerRef.current);
    });
    return () => {
      stopData();
      stopOtherTabs();
      stopTracker();
    };
  }, [queryClient]);

  return <NotificationNavigation />;
}

function refreshRecovery(ownerId: string | null | undefined) {
  if (ownerId !== undefined) void useRunRecoveryStore.getState().refresh(ownerId);
}
