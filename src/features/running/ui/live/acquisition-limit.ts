"use client";

import { useEffect, useState } from "react";

/**
 * The GPS acquisition (before the start) stops by itself: the UI shows how long it still runs. Whole minutes,
 * rounded up (never "0 min" while the GPS is still on).
 */

const MINUTE_MS = 60_000;
/** A minute counter needs no finer refresh. */
const REFRESH_MS = 15_000;

/** Minutes left before the acquisition stops by itself; null when no limit is known. */
export function acquisitionMinutesLeft(endsAt: number | null | undefined, now: number): number | null {
  if (typeof endsAt !== "number" || !Number.isFinite(endsAt) || !Number.isFinite(now)) return null;
  return Math.max(1, Math.ceil((endsAt - now) / MINUTE_MS));
}

/** Whole minutes of a limit given in milliseconds ("10 min" for ACQUISITION_MAX_MS). */
export function wholeMinutes(ms: number): number {
  return Math.max(1, Math.round(ms / MINUTE_MS));
}

/** acquisitionMinutesLeft, refreshed while the component is shown. */
export function useAcquisitionMinutesLeft(endsAt: number | null | undefined): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (typeof endsAt !== "number") return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), REFRESH_MS);
    return () => clearInterval(timer);
  }, [endsAt]);
  return acquisitionMinutesLeft(endsAt, now);
}
