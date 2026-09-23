"use client";

import { useState } from "react";
import { CheckCircle2, SkipForward, Target } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { formatTargetDistance, formatTargetTime } from "../format-ui";
import { expandPlan } from "../../model/intervals";
import { formatDistance, formatDuration } from "../../model/format";

import type { RunTrackerSnapshot } from "../../service/run-tracker";
import type { RunConfig } from "../../model/types";
import type { IntervalPhase, IntervalProgress } from "../../model/intervals";

import { cn } from "@/shared/lib/utils";

function ProgressBar({ ratio, tone = "amber", label }: { ratio: number; tone?: "amber" | "emerald" | "sky"; label: string }) {
  const clamped = Number.isFinite(ratio) ? Math.min(Math.max(ratio, 0), 1) : 0;
  return (
    <div
      aria-label={label}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(clamped * 100)}
      className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
      role="progressbar"
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-700 ease-out",
          tone === "amber" && "bg-gradient-to-r from-[#f59e0b] to-[#fbbf24]",
          tone === "emerald" && "bg-emerald-500",
          tone === "sky" && "bg-sky-500",
        )}
        style={{ width: `${clamped * 100}%` }}
      />
    </div>
  );
}

/** Distance or duration goal: bar, what is left, and the moment it is reached. */
export function GoalCard({ config, goal }: { config: RunConfig; goal: NonNullable<RunTrackerSnapshot["goal"]> }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  if (!config.goal) return null;
  const isDistance = config.goal.type === "distance";
  const target = config.goal.type === "distance" ? formatDistance(config.goal.meters, locale) : formatDuration(config.goal.ms);
  const remaining = isDistance ? formatDistance(goal.remaining, locale) : formatDuration(goal.remaining);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
          <Target aria-hidden className="h-4 w-4 text-amber-500" />
          {t("running.live.goal")}
          <span dir="ltr">{target}</span>
        </p>
        <span className="font-mono text-sm font-black tabular-nums text-slate-900 dark:text-white" dir="ltr">
          {Math.floor(goal.ratio * 100)}%
        </span>
      </div>
      <ProgressBar label={t("running.live.goal_progress")} ratio={goal.ratio} tone={goal.reached ? "emerald" : "amber"} />
      <p className={cn("mt-2 text-sm font-semibold", goal.reached ? "text-emerald-600 dark:text-emerald-400" : "text-slate-600 dark:text-slate-300")}>
        {goal.reached ? (
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 aria-hidden className="h-4 w-4" />
            {t("running.live.goal_reached")}
          </span>
        ) : (
          <>
            {t("running.live.remaining")} <span dir="ltr">{remaining}</span>
          </>
        )}
      </p>
    </section>
  );
}

export function usePhaseName(): (phase: IntervalPhase, repeats: number) => string {
  const t = useI18n();
  return (phase, repeats) => {
    switch (phase.kind) {
      case "warmup":
        return t("running.intervals.warmup");
      case "work":
        return phase.repeat !== null ? t("running.intervals.work_n", { n: phase.repeat, total: repeats }) : t("running.intervals.work");
      case "recovery":
        return phase.repeat !== null ? t("running.intervals.recovery_n", { n: phase.repeat, total: Math.max(repeats - 1, 1) }) : t("running.intervals.recovery");
      default:
        return t("running.intervals.cooldown");
    }
  };
}

const PHASE_TONE: Record<IntervalPhase["kind"], string> = {
  warmup: "bg-sky-500",
  work: "bg-amber-500",
  recovery: "bg-emerald-500",
  cooldown: "bg-sky-500",
};

/** Interval session: current phase, what is left in it, what comes next, and a manual "next phase". */
export function IntervalCard({
  config,
  progress,
  gpsDistance,
  onNextPhase,
}: {
  config: RunConfig;
  progress: IntervalProgress;
  gpsDistance: boolean;
  onNextPhase(): Promise<void>;
}) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const phaseName = usePhaseName();
  const [busy, setBusy] = useState(false);
  if (!config.intervals) return null;
  const phases = expandPlan(config.intervals);
  const repeats = config.intervals.repeats;
  const { phase } = progress;
  const next = phase ? phases[progress.phaseIndex + 1] ?? null : null;

  const targetLabel = (p: IntervalPhase) => (p.target.type === "time" ? formatTargetTime(p.target.ms / 1000) : formatTargetDistance(p.target.meters, locale));
  let ratio = 1;
  let remaining = "";
  if (phase) {
    if (phase.target.type === "time") {
      ratio = progress.phaseElapsedMs / phase.target.ms;
      remaining = formatDuration(progress.remainingMs);
    } else {
      ratio = progress.phaseDistanceM / phase.target.meters;
      remaining = formatDistance(progress.remainingM, locale);
    }
  }
  const distancePhaseWithoutGps = phase?.target.type === "distance" && !gpsDistance;

  const goNext = () => {
    setBusy(true);
    onNextPhase().finally(() => setBusy(false));
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
      <div aria-hidden className="mb-3 flex gap-1">
        {phases.map((p) => (
          <span
            className={cn(
              "h-1.5 flex-1 rounded-full",
              p.index < progress.phaseIndex ? PHASE_TONE[p.kind] : p.index === progress.phaseIndex ? cn(PHASE_TONE[p.kind], "animate-pulse") : "bg-slate-200 dark:bg-slate-700",
            )}
            key={p.index}
          />
        ))}
      </div>

      {progress.done || !phase ? (
        <p className="flex items-center gap-2 font-bold text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 aria-hidden className="h-5 w-5" />
          {t("running.live.intervals_done")}
        </p>
      ) : (
        <>
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0">
              <p className="text-lg font-black leading-tight text-slate-900 dark:text-white">{phaseName(phase, repeats)}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t("running.live.phase_target")} <span dir="ltr">{targetLabel(phase)}</span>
              </p>
            </div>
            <div className="flex-none text-end">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("running.live.remaining")}</p>
              <p className="font-mono text-2xl font-black tabular-nums text-slate-900 dark:text-white" dir="ltr">
                {remaining}
              </p>
            </div>
          </div>
          <div className="mt-3">
            <ProgressBar
              label={t("running.live.phase_progress")}
              ratio={ratio}
              tone={phase.kind === "work" ? "amber" : phase.kind === "recovery" ? "emerald" : "sky"}
            />
          </div>
          {next && (
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {t("running.live.next_phase")} <span className="font-semibold">{phaseName(next, repeats)}</span> · <span dir="ltr">{targetLabel(next)}</span>
            </p>
          )}
          {distancePhaseWithoutGps && <p className="mt-2 text-xs font-semibold text-amber-700 dark:text-amber-400">{t("running.live.distance_phase_no_gps")}</p>}
          <button
            className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 font-semibold text-slate-800 transition hover:border-amber-400 disabled:opacity-50 dark:border-slate-600 dark:text-slate-100"
            disabled={busy}
            onClick={goNext}
            type="button"
          >
            <SkipForward aria-hidden className="h-4 w-4 rtl:rotate-180" />
            {t("running.live.skip_phase")}
          </button>
        </>
      )}
    </section>
  );
}
