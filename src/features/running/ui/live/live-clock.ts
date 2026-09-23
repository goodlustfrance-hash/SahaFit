"use client";

import { useEffect, useState } from "react";

import type { RunSummary } from "../../model/types";

/**
 * Durations shown during a run, between two summaries of the tracker.
 *
 * The engine computes the times from event timestamps (elapsed = now − start, active = elapsed − pauses) when the
 * tracker asks for a summary. Between two summaries, while recording, both advance exactly like the wall clock; while
 * paused only the elapsed time does. This only moves the display forward to the current second: it never adds
 * distance and never changes the stored values. An automatic pause decided afterwards (with its real start time) is
 * applied by the next summary.
 */

export interface LiveTimes {
  elapsedMs: number;
  activeMs: number;
}

type ClockSummary = Pick<RunSummary, "status" | "startedAt" | "elapsedMs" | "activeMs">;

const finiteOrZero = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

export function liveTimes(summary: ClockSummary, now: number): LiveTimes {
  const elapsedMs = finiteOrZero(summary.elapsedMs);
  const activeMs = finiteOrZero(summary.activeMs);
  if (summary.startedAt === null || !Number.isFinite(summary.startedAt) || !Number.isFinite(now)) return { elapsedMs, activeMs };
  // The summary was computed at startedAt + elapsedMs
  const since = now - (summary.startedAt + elapsedMs);
  const delta = since > 0 ? since : 0;
  if (summary.status === "recording") return { elapsedMs: elapsedMs + delta, activeMs: activeMs + delta };
  if (summary.status === "paused") return { elapsedMs: elapsedMs + delta, activeMs };
  return { elapsedMs, activeMs };
}

/** liveTimes refreshed every second while the run is recording or paused. */
export function useLiveTimes(summary: ClockSummary | null): LiveTimes | null {
  const ticking = summary !== null && (summary.status === "recording" || summary.status === "paused");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [ticking]);

  if (!summary) return null;
  return liveTimes(summary, now);
}
