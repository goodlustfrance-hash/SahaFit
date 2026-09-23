"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Map as MapIcon } from "lucide-react";
import { useI18n } from "locales/client";

import { positionAtActiveTime } from "../trace-projection";
import { RunMap } from "../run-map";
import { getRunTracker } from "../../service/run-tracker";

import type { RunTrackerSnapshot } from "../../service/run-tracker";
import type { Lap } from "../../model/types";

import { cn } from "@/shared/lib/utils";

const OPEN_KEY = "sahafit.running.liveMapOpen";

function readOpen(): boolean {
  try {
    return window.localStorage.getItem(OPEN_KEY) === "1";
  } catch {
    return false;
  }
}

function writeOpen(open: boolean) {
  try {
    window.localStorage.setItem(OPEN_KEY, open ? "1" : "0");
  } catch {
    // private mode: the choice is simply not remembered
  }
}

/**
 * Collapsible live map. Closed, it is not mounted at all (no tiles, no battery); the recording never depends on it.
 * The trace uses the smoothed positions, split by segment.
 */
export function LiveMapPanel({ snapshot, laps }: { snapshot: RunTrackerSnapshot; laps: readonly Lap[] }) {
  const t = useI18n();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(readOpen()), []);

  const toggle = () => {
    setOpen((current) => {
      writeOpen(!current);
      return !current;
    });
  };

  // track() is append-only: a new array is built only when new points arrived
  const points = useMemo(
    () => (open ? getRunTracker().track().map((p) => ({ lat: p.sLat, lon: p.sLon, segment: p.segment, activeMs: p.activeMs })) : []),
    [open, snapshot.trackVersion, snapshot.sessionId],
  );
  const lapMarkers = useMemo(() => {
    if (!open) return [];
    const markers: Array<{ lat: number; lon: number; label: string }> = [];
    for (const lap of laps) {
      if (lap.kind === "final") continue;
      const position = positionAtActiveTime(points, lap.endActiveMs);
      if (position) markers.push({ ...position, label: String(lap.index + 1) });
    }
    return markers;
  }, [open, points, laps.length]);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/60">
      <button aria-expanded={open} className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-start" onClick={toggle} type="button">
        <MapIcon aria-hidden className="h-5 w-5 text-amber-500" />
        <span className="flex-1 font-semibold text-slate-900 dark:text-white">{open ? t("running.map.hide") : t("running.map.show")}</span>
        <ChevronDown aria-hidden className={cn("h-5 w-5 text-slate-400 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="px-3 pb-3">
          <RunMap className="h-72" current={snapshot.lastPosition} follow lapMarkers={lapMarkers} points={points} />
        </div>
      )}
    </section>
  );
}
