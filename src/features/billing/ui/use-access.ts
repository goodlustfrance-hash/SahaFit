"use client";

import { useCallback, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { Access } from "../model/access";

/** GET /api/billing/access, as the client sees it. */
export interface ClientAccess extends Omit<Access, "subscription"> {
  signedIn: boolean;
  payments: boolean;
  subscription: {
    plan: string;
    status: string;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    trialEnd: string | null;
  } | null;
}

const CACHE_KEY = "sahafit-access";
export const ACCESS_QUERY_KEY = ["billing-access"] as const;

function readCache(): ClientAccess | undefined {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as ClientAccess) : undefined;
  } catch {
    return undefined;
  }
}

async function fetchAccess(): Promise<ClientAccess> {
  const response = await fetch("/api/billing/access", { cache: "no-store", credentials: "same-origin" });
  if (!response.ok) throw new Error(`access ${response.status}`);
  const access = (await response.json()) as ClientAccess;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(access));
  } catch {
    // Private mode: the next offline visit simply does not know the access
  }
  return access;
}

/**
 * What the member may use. While it loads, or offline without any answer yet, `access` is the last known one (this
 * browser) or null: the locks then let the member through rather than blocking a paying member in the middle of a run.
 * The server checks again what it serves (runs upload, quotas, enrolments).
 */
export function useAccess() {
  const query = useQuery({ queryKey: ACCESS_QUERY_KEY, queryFn: fetchAccess, staleTime: 60_000, retry: 1 });
  const cached = typeof window === "undefined" ? undefined : readCache();
  const access = query.data ?? cached ?? null;
  return {
    access,
    loading: query.isLoading && !access,
    /** Blocked only when the server said so. */
    premium: access ? access.premium : true,
    refresh: () => query.refetch(),
  };
}

/** Forgets the access (after a payment or a sign-out) so that the next check asks the server again. */
export function useResetAccess() {
  const client = useQueryClient();
  return useCallback(() => {
    try {
      localStorage.removeItem(CACHE_KEY);
    } catch {
      // Nothing cached
    }
    void client.invalidateQueries({ queryKey: ACCESS_QUERY_KEY });
  }, [client]);
}

export function useResetAccessOnMount(reset: boolean) {
  const resetAccess = useResetAccess();
  useEffect(() => {
    if (reset) resetAccess();
  }, [resetAccess, reset]);
}
