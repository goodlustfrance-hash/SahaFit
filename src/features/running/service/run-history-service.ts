"use client";

import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { getRunTracker } from "./run-tracker";
import { getRunSync, requestRunSync } from "./run-sync-service";
import { getRunRepository } from "./run-storage";
import { getRunSessionLocks } from "./run-session-lock";
import {
  attachGuestRuns,
  deleteAllRuns,
  deleteRun,
  exportAllRuns,
  loadRunDetail,
  loadRunHistory,
  loadRunRecords,
  normalizeFilters,
  setManualDistance,
  updateRunMeta,
} from "./run-history-core";

import type {
  DeleteAllResult,
  RunDetail,
  RunExport,
  RunHistory,
  RunHistoryFilters,
  RunMetaPatch,
  RunRecordsResult,
} from "./run-history-core";

import { useSession } from "@/features/auth/lib/auth-client";

export type {
  DeleteAllResult,
  RunDetail,
  RunExport,
  RunHistory,
  RunHistoryFilters,
  RunHistoryItem,
  RunHistoryServerState,
  RunMetaPatch,
  RunRecordsResult,
} from "./run-history-core";
export { RunHistoryError } from "./run-history-core";

/**
 * React hooks of the run history (react-query). Shapes (see run-history-core.ts for the details):
 *
 * useRunHistory(filters) → UseQueryResult<RunHistory>
 *   RunHistory = { items: RunHistoryItem[] (finished runs, newest first); guestRunCount: number (guest runs that
 *   attachGuestRuns can give to the signed-in account); server: "ok" | "offline" | "unauthorized" | "error" |
 *   "signed_out"; localError: boolean }
 *   RunHistoryItem = RunListItem (model/aggregate: id, startedAt, mode, distanceM, distanceSource, activeMs,
 *   observedMs, activeKcal, calorieStatus, steps) & { title, syncState, origin: "local" | "server",
 *   summary?: RunSummary | null (local copies only), status, revision, endedAt, elapsedMs, avgPaceSecPerKm, feeling }
 *   Local headers of the signed-in account (guest runs when signed out) merged with GET /api/running/sessions by id
 *   (the local copy wins unless the server has a newer revision); offline → local only.
 *
 * useRunDetail(id) → UseQueryResult<RunDetail | null> (null: no such run for this account)
 *   RunDetail = { id, origin, ownerId, status, mode, config, title, note, feeling, manualDistanceM, revision,
 *   syncState, syncError, startedAt, endedAt, summary (replayed), track: TrackPoint[], fixes: Array<RawFix & {seq}>,
 *   statuses: Map<seq, FixStatus>, segments: Map<seq, segment>, events: RunEventRecord[], editable }
 *   GPX: toGpx({ title, startedAt, fixes, statuses, segments }). Errors: RunHistoryError "offline" | "unauthorized" |
 *   "server" when the run is only on the server and cannot be read now.
 *
 * useRunRecords() → UseQueryResult<RunRecordsResult> = { records: PersonalRecords; usedRunCount } — from the runs
 *   whose log is on this device.
 *
 * useRunMutations() → { updateRunMeta(id, { title?, note?, feeling? }), setManualDistance(id, meters | null),
 *   deleteRun(id, serverRevision?), attachGuestRuns(userId) → number, exportAllRuns() → RunExport { blob, filename,
 *   deviceRunCount, account }, deleteAllRuns() → DeleteAllResult { deletedLocal, server, skipped } }
 *   Every mutation refreshes the running queries. Errors are RunHistoryError (invalid_input, not_found, not_finished,
 *   not_treadmill, offline...) or RunStorageError (local storage).
 */

export const RUNNING_QUERY_KEY = ["running"] as const;

export const runningQueryKeys = {
  all: RUNNING_QUERY_KEY,
  history: (ownerId: string | null, filters: ReturnType<typeof normalizeFilters>) =>
    ["running", "history", ownerId ?? "guest", filters] as const,
  detail: (ownerId: string | null, id: string) => ["running", "detail", ownerId ?? "guest", id] as const,
  records: (ownerId: string | null) => ["running", "records", ownerId ?? "guest"] as const,
};

/** Signed-in user id (null for a guest) and whether the session is known yet. */
export function useRunOwner(): { ownerId: string | null; ready: boolean } {
  const { data, isPending } = useSession();
  return { ownerId: data?.user?.id ?? null, ready: !isPending };
}

const historyDeps = () => ({
  repository: getRunRepository(),
  sync: getRunSync(),
  fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
  now: () => Date.now(),
  requestSync: requestRunSync,
  async busySessionIds() {
    const held = await getRunSessionLocks().held();
    const snapshot = getRunTracker().getSnapshot();
    if (snapshot.sessionId && snapshot.phase !== "finished" && snapshot.phase !== "idle") held.add(snapshot.sessionId);
    return held;
  },
});

export function useRunHistory(filters: RunHistoryFilters = {}) {
  const { ownerId, ready } = useRunOwner();
  const normalized = normalizeFilters(filters);
  return useQuery<RunHistory>({
    queryKey: runningQueryKeys.history(ownerId, normalized),
    queryFn: () => loadRunHistory(historyDeps(), ownerId, normalized),
    enabled: ready,
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
}

export function useRunDetail(id: string) {
  const { ownerId, ready } = useRunOwner();
  return useQuery<RunDetail | null>({
    queryKey: runningQueryKeys.detail(ownerId, id),
    queryFn: () => loadRunDetail(historyDeps(), id, ownerId),
    enabled: ready && typeof id === "string" && id.length > 0,
    staleTime: 60_000,
    // Offline or unauthorized is not fixed by retrying at once
    retry: false,
  });
}

export function useRunRecords() {
  const { ownerId, ready } = useRunOwner();
  return useQuery<RunRecordsResult>({
    queryKey: runningQueryKeys.records(ownerId),
    queryFn: () => loadRunRecords(historyDeps(), ownerId),
    enabled: ready,
    staleTime: 60_000,
  });
}

export interface RunMutations {
  updateRunMeta(id: string, patch: RunMetaPatch): Promise<void>;
  setManualDistance(id: string, meters: number | null): Promise<void>;
  deleteRun(id: string, serverRevision?: number): Promise<void>;
  attachGuestRuns(userId: string): Promise<number>;
  exportAllRuns(): Promise<RunExport>;
  deleteAllRuns(): Promise<DeleteAllResult>;
}

export function useRunMutations(): RunMutations {
  const queryClient = useQueryClient();
  const { ownerId } = useRunOwner();

  return useMemo(() => {
    const refreshAfter = async <T>(task: Promise<T>): Promise<T> => {
      try {
        return await task;
      } finally {
        void queryClient.invalidateQueries({ queryKey: RUNNING_QUERY_KEY });
      }
    };
    return {
      updateRunMeta: (id, patch) => refreshAfter(updateRunMeta(historyDeps(), ownerId, id, patch)),
      setManualDistance: (id, meters) => refreshAfter(setManualDistance(historyDeps(), ownerId, id, meters)),
      deleteRun: (id, serverRevision) => refreshAfter(deleteRun(historyDeps(), ownerId, id, serverRevision)),
      attachGuestRuns: (userId) => refreshAfter(attachGuestRuns(historyDeps(), userId)),
      exportAllRuns: () => exportAllRuns(historyDeps(), ownerId),
      deleteAllRuns: () => refreshAfter(deleteAllRuns(historyDeps(), ownerId)),
    };
  }, [queryClient, ownerId]);
}
