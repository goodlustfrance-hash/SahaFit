"use client";

import { useMemo } from "react";

import { useRunHistory, useRunOwner } from "../../service/run-history-service";

import type { RunHistoryItem, RunHistoryServerState } from "../../service/run-history-service";
import type { RunListItem } from "../../model/aggregate";
import type { RunRowData } from "./run-row";

/** A run of the history as the history screens use it: row data plus the list item used by the totals. */
export interface HistoryRun extends RunRowData {
  listItem: RunListItem;
  origin: RunHistoryItem["origin"];
  revision: number;
}

export function toHistoryRun(item: RunHistoryItem): HistoryRun {
  return {
    id: item.id,
    startedAt: item.startedAt,
    mode: item.mode,
    title: item.title,
    distanceM: item.distanceM,
    distanceSource: item.distanceSource,
    activeMs: item.activeMs,
    avgPaceSecPerKm: item.avgPaceSecPerKm,
    steps: item.steps,
    syncState: item.syncState,
    finished: item.status === "finished",
    listItem: item,
    origin: item.origin,
    revision: item.revision,
  };
}

export interface RunListState {
  /** Finished runs, newest first (every period and type: the screens filter). */
  runs: HistoryRun[];
  loading: boolean;
  /** The list could not be loaded at all. */
  failed: boolean;
  /** Whether the runs of the account are included, or why not (null while loading). */
  server: RunHistoryServerState | null;
  localError: boolean;
  guestRunCount: number;
  ownerId: string | null;
  refetch(): void;
}

/** All the runs of the current owner (the account, or the guest runs of this device when signed out). */
export function useRunList(): RunListState {
  const { ownerId } = useRunOwner();
  const query = useRunHistory();
  const { data } = query;
  const runs = useMemo(() => (data?.items ?? []).map(toHistoryRun), [data]);
  return {
    runs,
    loading: query.isPending,
    failed: query.isError && !data,
    server: data?.server ?? null,
    localError: data?.localError ?? false,
    guestRunCount: data?.guestRunCount ?? 0,
    ownerId,
    refetch: () => void query.refetch(),
  };
}
