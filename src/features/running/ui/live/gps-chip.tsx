"use client";

import { useCurrentLocale, useI18n } from "locales/client";

import { formatAccuracy } from "../format-ui";

import type { GpsSignal } from "../../model/types";

import { cn } from "@/shared/lib/utils";

const BARS: Record<GpsSignal, number> = {
  idle: 0,
  searching: 0,
  unavailable: 0,
  denied: 0,
  unsupported: 0,
  stale: 1,
  weak: 1,
  fair: 2,
  good: 3,
};

const TONE: Record<GpsSignal, string> = {
  good: "text-emerald-400",
  fair: "text-lime-300",
  weak: "text-amber-400",
  stale: "text-amber-400",
  searching: "text-sky-300",
  idle: "text-slate-400",
  unavailable: "text-rose-400",
  denied: "text-rose-400",
  unsupported: "text-rose-400",
};

export function useSignalLabel(): (signal: GpsSignal) => string {
  const t = useI18n();
  return (signal) => {
    switch (signal) {
      case "good":
        return t("running.gps.good");
      case "fair":
        return t("running.gps.fair");
      case "weak":
        return t("running.gps.weak");
      case "stale":
        return t("running.gps.stale");
      case "searching":
        return t("running.gps.searching");
      case "unavailable":
        return t("running.gps.unavailable");
      case "denied":
        return t("running.gps.denied");
      case "unsupported":
        return t("running.gps.unsupported");
      default:
        return t("running.gps.idle");
    }
  };
}

/** GPS indicator: three bars, a word and the accuracy. Made for the dark live panel. */
export function GpsChip({ signal, accuracyM, className }: { signal: GpsSignal; accuracyM: number | null; className?: string }) {
  const locale = useCurrentLocale();
  const label = useSignalLabel()(signal);
  const bars = BARS[signal];
  const showAccuracy = accuracyM !== null && signal !== "denied" && signal !== "unsupported" && signal !== "idle";

  return (
    <span
      className={cn("inline-flex min-h-8 items-center gap-2 rounded-full bg-white/10 px-3 text-xs font-bold backdrop-blur", TONE[signal], className)}
    >
      <span aria-hidden className="flex h-3.5 items-end gap-0.5">
        {[1, 2, 3].map((bar) => (
          <span
            className={cn("w-1 rounded-sm", bar <= bars ? "bg-current" : "bg-white/25", signal === "searching" && "animate-pulse")}
            key={bar}
            style={{ height: `${bar * 33}%` }}
          />
        ))}
      </span>
      <span>{label}</span>
      {showAccuracy && (
        <span className="font-mono tabular-nums text-white/80" dir="ltr">
          {formatAccuracy(accuracyM, locale)}
        </span>
      )}
    </span>
  );
}
