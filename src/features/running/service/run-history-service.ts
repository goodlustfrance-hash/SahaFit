"use client";

import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useRunningOwner } from "./use-running-owner";
import { requestSessionCheck } from "./session-check";
import { getRunTracker } from "./run-tracker";
import { getRunSync, requestRunSync } from "./run-sync-service";
import { getRunRepository } from "./run-storage";
import { getRunSessionLocks } from "./run-session-lock";
import {
  attachGuestRuns,
  combineRunHistory,
  deleteAllRuns,
  deleteRun,
  exportAllRuns,
  loadLocalRunHistory,
  loadRunDetail,
  loadRunRecords,
  loadServerRunHistory,
  normalizeFilters,
  refreshRunFromServer,
  setManualDistance,
  updateRunMeta,
} from "./run-history-core";

import type { QueryClient } from "@tanstack/react-query";
import type {
  DeleteAllResult,
  LocalRunHistory,
  RunDetail,
  RunExport,
  RunHistory,
  RunHistoryFilters,
  RunMetaPatch,
  RunRecordsResult,
  ServerRunHistory,
} from "./run-history-core";

export type {
  DeleteAllResult,
  ManualDistanceProblem,
  RunDetail,
  RunExport,
  RunHistory,
  RunHistoryFilters,
  RunHistoryItem,
  RunHistoryServerState,
  RunMetaPatch,
  RunRecordsResult,
} from "./run-history-core";
export {
  manualDistanceProblem,
  MAX_MANUAL_DISTANCE_M,
  MAX_MANUAL_SPEED_KMH,
  MIN_MANUAL_DISTANCE_M,
  RunHistoryError,
} from "./run-history-core";

/**
 * React hooks of the run history (react-query). Shapes (see run-history-core.ts for the details):
 *
 * useRunHistory(filters) → RunHistoryQuery { data: RunHistory | undefined; isPending; isError; refetch() }
 *   RunHistory = { items: RunHistoryItem[] (finished runs, newest first); guestRunCount: number (guest runs that
 *   attachGuestRuns can give to the signed-in account); server: "ok" | "pending" | "offline" | "unauthorized" |
 *   "account_mismatch" | "error" | "signed_out"; localError: boolean }
 *   RunHistoryItem = RunListItem (model/aggregate: id, startedAt, mode, distanceM, distanceSource, activeMs,
 *   observedMs, activeKcal, calorieStatus, steps) & { title, syncState, origin: "local" | "server",
 *   summary?: RunSummary | null (local copies only), status, revision, endedAt, elapsedMs, avgPaceSecPerKm, feeling }
 *   The local runs come first (two queries: the device never waits for the network, isPending only covers the
 *   device), then are merged with GET /api/running/sessions by id (the local copy wins unless the server has a newer
 *   revision; server "pending" until then); offline or stalled (8 s) → local only.
 *
 * useRunDetail(id) → UseQueryResult<RunDetail | null> (null: no such run for this account)
 *   RunDetail = { id, origin, ownerId, status, mode, config, title, note, feeling, manualDistanceM, revision,
 *   syncState, syncError, startedAt, endedAt, summary (replayed), track: TrackPoint[], fixes: Array<RawFix & {seq}>,
 *   statuses: Map<seq, FixStatus>, segments: Map<seq, segment>, events: RunEventRecord[], editable }
 *   The local copy is shown at once; a synced copy of the account is then compared with the server copy in the
 *   background and reloaded when the server holds a newer revision (edited on another device).
 *   GPX: toGpx({ title, startedAt, fixes, statuses, segments }). Errors: RunHistoryError "offline" | "unauthorized" |
 *   "account_mismatch" | "server" when the run is only on the server and cannot be read now.
 *
 * useRunRecords() → UseQueryResult<RunRecordsResult> = { records: PersonalRecords; usedRunCount } — from the runs
 *   whose log is on this device.
 *
 * useRunMutations() → { updateRunMeta(id, { title?, note?, feeling? }), setManualDistance(id, meters | null),
 *   deleteRun(id, serverRevision?), attachGuestRuns(userId) → number, attachGuestRun(id) → number,
 *   exportAllRuns() → RunExport { blob, filename, deviceRunCount, account }, deleteAllRuns() → DeleteAllResult
 *   { deletedLocal, server, skipped } }
 *   Every mutation refreshes the running queries. Errors are RunHistoryError (invalid_input,
 *   manual_distance_too_fast, not_found, not_finished, not_treadmill, offline, account_mismatch...) or
 *   RunStorageError (local storage).
 */

export const RUNNING_QUERY_KEY = ["running"] as const;

type HistoryFilterKey = ReturnType<typeof normalizeFilters>;

export const runningQueryKeys = {
  all: RUNNING_QUERY_KEY,
  history: (ownerId: string | null) => ["running", "history", ownerId ?? "guest"] as const,
  historyLocal: (ownerId: string | null, filters: HistoryFilterKey) => ["running", "history", ownerId ?? "guest", filters, "local"] as const,
  historyServer: (ownerId: string | null, filters: HistoryFilterKey) => ["running", "history", ownerId ?? "guest", filters, "server"] as const,
  detail: (ownerId: string | null, id: string) => ["running", "detail", ownerId ?? "guest", id] as const,
  records: (ownerId: string | null) => ["running", "records", ownerId ?? "guest"] as const,
  /** Background comparison of a local copy with the server copy (outside "running": a data change does not redo it). */
  detailCheck: (ownerId: string | null, id: string) => ["running-detail-check", ownerId ?? "guest", id] as const,
};

/** Signed-in user id (null for a guest) and whether the session is known yet. */
export function useRunOwner(): { ownerId: string | null; ready: boolean } {
  // Never waits forever for an unreachable session (offline): see running-owner.ts
  const { ownerId, known } = useRunningOwner();
  return { ownerId, ready: known };
}

const historyDeps = () => ({
  repository: getRunRepository(),
  sync: getRunSync(),
  fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
  now: () => Date.now(),
  requestSync: requestRunSync,
  // 401/409: the session of this page is stale (e.g. another account signed in in another tab)
  onStaleSession: requestSessionCheck,
  async busySessionIds() {
    const held = await getRunSessionLocks().held();
    const snapshot = getRunTracker().getSnapshot();
    if (snapshot.sessionId && snapshot.phase !== "finished" && snapshot.phase !== "idle") held.add(snapshot.sessionId);
    return held;
  },
});

const SIGNED_OUT: ServerRunHistory = { items: null, state: "signed_out", deletedIds: [], purgedIds: [] };

/** Keeps the previous data while a new key loads, but never the data of another account. */
const sameOwnerPlaceholder =
  <T>(ownerKey: string) =>
  (previous: T | undefined, previousQuery: { queryKey: readonly unknown[] } | undefined): T | undefined =>
    previousQuery?.queryKey[2] === ownerKey ? previous : undefined;

export interface RunHistoryQuery {
  /** The runs of the device as soon as they are read, merged with the runs of the account once the server answered. */
  data: RunHistory | undefined;
  /** The runs of the device are not read yet. */
  isPending: boolean;
  isError: boolean;
  refetch(): Promise<unknown>;
}

/**
 * Every running query uses networkMode "always": react-query pauses queries while the browser is offline by default,
 * but these read IndexedDB first and report "offline" themselves for the server part (a run finished in airplane mode
 * must show its summary).
 */
export function useRunHistory(filters: RunHistoryFilters = {}): RunHistoryQuery {
  const { ownerId, ready } = useRunOwner();
  const queryClient = useQueryClient();
  const normalized = normalizeFilters(filters);
  const ownerKey = ownerId ?? "guest";

  const local = useQuery<LocalRunHistory>({
    queryKey: runningQueryKeys.historyLocal(ownerId, normalized),
    networkMode: "always",
    queryFn: () => loadLocalRunHistory(historyDeps(), ownerId, normalized),
    enabled: ready,
    staleTime: 30_000,
    placeholderData: sameOwnerPlaceholder<LocalRunHistory>(ownerKey),
  });
  const server = useQuery<ServerRunHistory>({
    queryKey: runningQueryKeys.historyServer(ownerId, normalized),
    networkMode: "always",
    queryFn: async () => {
      const result = await loadServerRunHistory(historyDeps(), ownerId, normalized);
      // Copies deleted on the account were removed from the device: the device lists and the records change too
      if (result.purgedIds.length > 0) {
        void queryClient.invalidateQueries({ queryKey: runningQueryKeys.history(ownerId), predicate: (query) => query.queryKey[4] === "local" });
        void queryClient.invalidateQueries({ queryKey: runningQueryKeys.records(ownerId) });
      }
      return result;
    },
    enabled: ready && ownerId !== null,
    staleTime: 30_000,
    // Never throws (offline, 409... are states); a stalled request is abandoned after its deadline
    retry: false,
    placeholderData: sameOwnerPlaceholder<ServerRunHistory>(ownerKey),
  });

  const localData = local.data;
  const serverData = ownerId === null ? SIGNED_OUT : server.data;
  const data = useMemo(() => (localData ? combineRunHistory(localData, serverData) : undefined), [localData, serverData]);
  const { refetch: refetchLocal } = local;
  const { refetch: refetchServer } = server;
  return {
    data,
    isPending: local.isPending,
    isError: local.isError,
    refetch: () => Promise.all([refetchLocal(), ownerId !== null ? refetchServer() : null]),
  };
}

/** Revision of the server copy of `id` in the loaded history lists of this account (undefined when not listed). */
function listedServerRevision(queryClient: QueryClient, ownerId: string | null, id: string): number | undefined {
  let revision: number | undefined;
  for (const [key, data] of queryClient.getQueriesData<ServerRunHistory>({ queryKey: runningQueryKeys.history(ownerId) })) {
    if (key[4] !== "server" || !data?.items) continue;
    for (const item of data.items) if (item.id === id && (revision === undefined || item.revision > revision)) revision = item.revision;
  }
  return revision;
}

export function useRunDetail(id: string) {
  const { ownerId, ready } = useRunOwner();
  const queryClient = useQueryClient();
  const detailKey = runningQueryKeys.detail(ownerId, id);
  const query = useQuery<RunDetail | null>({
    queryKey: detailKey,
    networkMode: "always",
    // The local copy at once; the comparison with the server copy runs below, in the background
    queryFn: () => loadRunDetail(historyDeps(), id, ownerId, { checkServer: false }),
    enabled: ready && typeof id === "string" && id.length > 0,
    staleTime: 60_000,
    // Offline or unauthorized is not fixed by retrying at once
    retry: false,
  });

  const detail = query.data;
  const canCompare =
    ready && ownerId !== null && !!detail && detail.origin === "local" && detail.ownerId === ownerId && detail.syncState === "synced";
  useQuery<boolean>({
    queryKey: runningQueryKeys.detailCheck(ownerId, id),
    networkMode: "always",
    queryFn: async () => {
      const serverRevision = listedServerRevision(queryClient, ownerId, id);
      const refreshed = await refreshRunFromServer(historyDeps(), id, ownerId, { serverRevision });
      if (refreshed) void queryClient.invalidateQueries({ queryKey: RUNNING_QUERY_KEY });
      return refreshed;
    },
    enabled: canCompare,
    staleTime: 60_000,
    retry: false,
  });

  return query;
}

export function useRunRecords() {
  const { ownerId, ready } = useRunOwner();
  return useQuery<RunRecordsResult>({
    queryKey: runningQueryKeys.records(ownerId),
    networkMode: "always",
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
  /** Gives one guest run of this device to the signed-in account (0 when signed out or already attached). */
  attachGuestRun(id: string): Promise<number>;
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
      attachGuestRun: (id) => (ownerId ? refreshAfter(attachGuestRuns(historyDeps(), ownerId, [id])) : Promise.resolve(0)),
      exportAllRuns: () => exportAllRuns(historyDeps(), ownerId),
      deleteAllRuns: () => refreshAfter(deleteAllRuns(historyDeps(), ownerId)),
    };
  }, [queryClient, ownerId]);
}
