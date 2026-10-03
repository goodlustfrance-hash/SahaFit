"use client";

import { useState } from "react";
import { Flag, Loader2, Pause, Play, Square } from "lucide-react";
import { useI18n } from "locales/client";

import { HoldButton } from "./hold-button";

import type { RunTrackerPhase } from "../../service/run-tracker";

import { cn } from "@/shared/lib/utils";

interface RunControlsProps {
  phase: RunTrackerPhase;
  onPause(): Promise<void>;
  onResume(): Promise<void>;
  onLap(): Promise<void>;
  onFinish(): void;
  finishing: boolean;
  /** Extra offset when the workout timer bar is docked above the navigation. */
  raised?: boolean;
}

/**
 * Pause / Reprendre (the biggest), Tour, Terminer (held 1.2 s, no dialog). Rendered last in the live screen and sticky
 * above the bottom navigation, so the controls stay reachable while the runner scrolls to the map.
 */
export function RunControls({ phase, onPause, onResume, onLap, onFinish, finishing, raised = false }: RunControlsProps) {
  const t = useI18n();
  const [pending, setPending] = useState<"pause" | "lap" | null>(null);
  const paused = phase === "paused";
  // After a failed end write the phase stays "finishing": pause and lap are over, but the end can be retried
  const busy = finishing || phase === "finishing";

  const run = (kind: "pause" | "lap", action: () => Promise<void>) => {
    if (pending) return;
    setPending(kind);
    action().finally(() => setPending(null));
  };

  return (
    <div
      className={cn(
        "sticky z-20 -mx-3 border-t border-slate-200/70 bg-white/90 px-3 pt-3 backdrop-blur-xl dark:border-slate-700/60 dark:bg-[#232324]/90 sm:-mx-6 sm:px-6",
        // Above the navigation, which grows by the home indicator inset (iPhone, installed app)
        "pb-3",
        raised ? "bottom-[calc(6.6rem+env(safe-area-inset-bottom))] lg:bottom-16" : "bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0",
      )}
    >
      <div className="flex items-center gap-3">
        {paused ? (
          <div className="flex-1" />
        ) : (
          <button
            aria-label={t("running.controls.lap")}
            className="flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl border border-slate-300 font-bold text-slate-800 transition active:scale-95 disabled:opacity-50 dark:border-slate-600 dark:text-slate-100"
            disabled={busy || pending !== null}
            onClick={() => run("lap", onLap)}
            type="button"
          >
            <Flag aria-hidden className="h-5 w-5" />
            <span className="text-xs">{t("running.controls.lap")}</span>
          </button>
        )}

        <button
          aria-label={paused ? t("running.controls.resume") : t("running.controls.pause")}
          className={cn(
            "flex h-20 w-20 flex-none items-center justify-center rounded-full shadow-lg ring-4 transition active:scale-95 disabled:opacity-60",
            paused
              ? "bg-gradient-to-br from-emerald-500 to-emerald-600 text-white ring-emerald-500/25"
              : "bg-gradient-to-br from-[#f59e0b] to-[#fbbf24] text-amber-950 ring-amber-500/25",
          )}
          disabled={busy || pending !== null}
          onClick={() => run("pause", paused ? onResume : onPause)}
          type="button"
        >
          {pending === "pause" ? (
            <Loader2 aria-hidden className="h-8 w-8 animate-spin" />
          ) : paused ? (
            <Play aria-hidden className="h-9 w-9 translate-x-[2px] fill-current" />
          ) : (
            <Pause aria-hidden className="h-9 w-9 fill-current" />
          )}
        </button>

        <HoldButton
          className="flex min-h-16 flex-1 items-center justify-center rounded-2xl bg-rose-600 font-bold text-white transition disabled:opacity-60"
          disabled={finishing}
          label={t("running.controls.finish_hold")}
          onConfirm={onFinish}
        >
          {finishing ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <Square aria-hidden className="h-5 w-5 fill-current" />}
          <span className="flex flex-col items-start leading-tight">
            <span className="text-xs">{t("running.controls.finish")}</span>
            <span className="text-[10px] font-semibold opacity-80">{t("running.controls.hold")}</span>
          </span>
        </HoldButton>
      </div>
      <p className="mt-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {paused ? t("running.controls.resume") : t("running.controls.pause")}
      </p>
    </div>
  );
}
