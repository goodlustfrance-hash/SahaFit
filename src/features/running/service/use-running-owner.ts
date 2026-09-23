"use client";

import { useEffect, useState } from "react";

import { readCachedOwner, resolveRunningOwner, SESSION_WAIT_MS, shouldCacheOwner, writeCachedOwner } from "./running-owner";

import type { RunningOwner } from "./running-owner";

import { useSession } from "@/features/auth/lib/auth-client";

const browserStorage = () => (typeof window === "undefined" ? null : window.localStorage);

/**
 * Owner of the local runs (see running-owner.ts): the signed-in account when the session answers; while it is
 * pending (after SESSION_WAIT_MS, or at once when offline) or when it failed, the last account confirmed on this
 * device, else guest mode.
 */
export function useRunningOwner(): RunningOwner {
  const { data, isPending, error } = useSession();
  const [mounted, setMounted] = useState(false);
  const [waitOver, setWaitOver] = useState(false);
  const sessionUserId = data?.user?.id ?? null;
  const sessionFailed = Boolean(error);

  useEffect(() => {
    setMounted(true);
    if (typeof navigator !== "undefined" && navigator.onLine === false) setWaitOver(true);
    const timer = window.setTimeout(() => setWaitOver(true), SESSION_WAIT_MS);
    const onOffline = () => setWaitOver(true);
    window.addEventListener("offline", onOffline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Remember every ANSWERED session (a sign-out stores null: the next offline start is a guest); never a failure
  useEffect(() => {
    if (shouldCacheOwner({ mounted, sessionPending: isPending, sessionFailed })) writeCachedOwner(browserStorage(), sessionUserId);
  }, [mounted, isPending, sessionFailed, sessionUserId]);

  return resolveRunningOwner({
    mounted,
    sessionPending: isPending,
    sessionFailed,
    sessionUserId,
    waitOver,
    cachedOwnerId: mounted ? readCachedOwner(browserStorage()) : undefined,
  });
}
