"use client";

import { useSyncExternalStore } from "react";

import { getRunTracker, IDLE_SNAPSHOT } from "./run-tracker";

import type { RunTrackerSnapshot } from "./run-tracker";

/**
 * Live state of the run tracker for React. Subscribing (mounting, navigating) never starts or stops anything.
 * The server snapshot is the idle one, so a page rendered on the server never claims a run in progress.
 */

const subscribe = (listener: () => void) => getRunTracker().subscribe(listener);
const getSnapshot = () => getRunTracker().getSnapshot();
const getServerSnapshot = () => IDLE_SNAPSHOT;

export function useRunTracker(): RunTrackerSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
