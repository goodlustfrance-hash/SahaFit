"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { trainingSessionActivity } from "../model/training-session";

import { getRunTracker } from "@/features/running/service/run-tracker";
import { useHiitStore } from "@/features/hiit/service/hiit-controller";

const subscribeRunTracker = (listener: () => void) => getRunTracker().subscribe(listener);
const runPhase = () => getRunTracker().getSnapshot().phase;
/**
 * A paused run's last sign of life (wall ms): its last write, its last GPS fix (a paused GPS run keeps recording them)
 * or its start, whichever is last; null otherwise (a recording run counts anyway, and its writes would re-render).
 */
const runAliveAt = () => {
  const { phase, storage, signal, summary } = getRunTracker().getSnapshot();
  if (phase !== "paused") return null;
  const signs = [storage.lastSavedAt, signal.lastFixAt, summary?.startedAt ?? null].filter((at): at is number => typeof at === "number");
  return signs.length > 0 ? Math.max(...signs) : null;
};

/**
 * True while a run or a HIIT session is going on in this page, and false again when it ends: both stores are watched,
 * so what shows on top of the app is chosen again at that moment. A paused session counts for an hour after its last
 * sign of life (model/training-session.ts): the hook looks again at that moment, and each time the app comes back to
 * the screen (a sleeping phone's timer can run late).
 */
export function useTrainingSessionActive(): boolean {
  const run = useSyncExternalStore(subscribeRunTracker, runPhase, () => "idle" as const);
  const runAlive = useSyncExternalStore(subscribeRunTracker, runAliveAt, () => null);
  const hiitStatus = useHiitStore((state) => state.run?.status ?? null);
  // The heartbeat only matters once paused: selected then only, so a running session does not re-render every 5 s
  const hiitAlive = useHiitStore((state) => (state.run?.status === "paused" ? state.run.lastAliveAt : null));
  const [, setClockTick] = useState(0);

  // Read at each render: any change of either store, or the tick below, renders this again with the current time
  const signs = { runPhase: run, runAliveAt: runAlive, hiitStatus, hiitAliveAt: hiitAlive };
  const { active, recheckAt } = trainingSessionActivity(signs, Date.now());

  useEffect(() => {
    if (recheckAt === null) return;
    const tick = () => setClockTick((value) => value + 1);
    const timer = window.setTimeout(tick, Math.max(0, recheckAt - Date.now()) + 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [recheckAt]);

  return active;
}
