"use client";

import { useCurrentLocale, useI18n } from "locales/client";

import { liveCadenceView } from "./live-cadence";
import { GpsChip } from "./gps-chip";
import { formatCount, shownRunDistance } from "../format-ui";
import { runningTextKey } from "../app-texts";
import { distanceParts, formatDuration, formatPace, kcalParts, NO_VALUE } from "../../model/format";

import type { ReactNode } from "react";
import type { RunTrackerSnapshot } from "../../service/run-tracker";
import type { RunSummary } from "../../model/types";
import type { LiveTimes } from "./live-clock";

import { cn } from "@/shared/lib/utils";
import { useNativePlatform } from "@/shared/lib/native/use-native-app";

interface LiveMetricsProps {
  snapshot: RunTrackerSnapshot;
  summary: RunSummary;
  times: LiveTimes;
}

/** Status of the run, for the pill at the top of the live panel. */
function useStatusLabel(snapshot: RunTrackerSnapshot, summary: RunSummary): { label: string; tone: "recording" | "paused" | "busy" } {
  const t = useI18n();
  if (snapshot.phase === "finishing") return { label: t("running.live.saving"), tone: "busy" };
  if (snapshot.phase === "paused") {
    return { label: summary.pauseKind === "auto" ? t("running.live.auto_paused") : t("running.live.paused"), tone: "paused" };
  }
  return { label: t("running.live.recording"), tone: "recording" };
}

/** Why the current pace is "—" (short, shown under the value). */
function usePaceReason(snapshot: RunTrackerSnapshot, summary: RunSummary): string | null {
  const t = useI18n();
  if (summary.currentPaceSecPerKm !== null) return null;
  if (snapshot.phase === "paused") return t("running.live.pace_paused");
  const signal = snapshot.signal.signal;
  if (signal === "searching" || signal === "stale" || signal === "unavailable" || signal === "denied") return t("running.live.pace_no_gps");
  return t("running.live.pace_not_enough");
}

/** Distance, duration and pace first: huge tabular numbers, always left-to-right. */
export function LiveMetrics({ snapshot, summary, times }: LiveMetricsProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const status = useStatusLabel(snapshot, summary);
  const paceReason = usePaceReason(snapshot, summary);
  const treadmill = snapshot.config?.mode === "treadmill";
  // The live distance (the counted distance only grows by committed chords, up to about 100 m behind the runner);
  // "—" when nothing measures it yet: a distance never measured is not a measured 0 m
  const shown = shownRunDistance(summary, snapshot.config?.mode);
  const distance = distanceParts(shown.meters, locale);
  const paused = snapshot.phase === "paused";

  let distanceNote: string | null = null;
  if (summary.distanceSource === "steps_estimate") distanceNote = t("running.live.distance_from_steps");
  else if (shown.unmeasured === "treadmill") distanceNote = t("running.live.distance_after");
  else if (shown.unmeasured === "no_gps_fix") distanceNote = t("running.live.distance_no_gps");

  // A treadmill run has no current pace: its average pace over the active time comes second
  const secondPace = treadmill
    ? { label: t("running.metrics.avg_pace"), value: formatPace(summary.avgPaceSecPerKm), reason: summary.avgPaceSecPerKm === null ? t("running.live.pace_no_distance") : null }
    : { label: t("running.metrics.current_pace"), value: formatPace(summary.currentPaceSecPerKm), reason: paceReason };

  return (
    <section
      aria-label={t("running.live.metrics_label")}
      className={cn(
        "relative overflow-hidden rounded-3xl bg-gradient-to-b from-slate-900 via-slate-900 to-black p-5 text-white shadow-xl ring-1 ring-white/5",
        status.tone === "recording" && "shadow-amber-900/30",
      )}
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#b45309] via-[#f59e0b] to-[#fbbf24]",
          paused && "opacity-40",
        )}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={cn(
            "inline-flex min-h-8 items-center gap-2 rounded-full px-3 text-xs font-black uppercase tracking-widest",
            status.tone === "recording" && "bg-amber-500 text-amber-950",
            status.tone === "paused" && "bg-white/15 text-amber-300",
            status.tone === "busy" && "bg-white/15 text-white",
          )}
          role="status"
        >
          <span
            aria-hidden
            className={cn(
              "h-2 w-2 rounded-full",
              status.tone === "recording" ? "animate-pulse bg-amber-950" : "bg-current",
              status.tone === "paused" && "animate-pulse",
            )}
          />
          {status.label}
        </span>
        {!treadmill && <GpsChip accuracyM={snapshot.signal.accuracyM} signal={snapshot.signal.signal} />}
        {treadmill && <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-slate-300">{t("running.modes.treadmill")}</span>}
      </div>

      <div className={cn("mt-5 text-center transition-opacity", paused && "opacity-70")}>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300/90">{t("running.metrics.distance")}</p>
        <p className="mt-1 flex items-baseline justify-center gap-2" dir="ltr">
          <span className="font-mono text-7xl font-black leading-none tabular-nums tracking-tight sm:text-8xl">{distance ? distance.value : NO_VALUE}</span>
          {distance && <span className="text-2xl font-bold text-white/70">{distance.unit}</span>}
        </p>
        {distanceNote && <p className="mt-1 text-xs text-white/60">{distanceNote}</p>}
      </div>

      <div className={cn("mt-6 grid grid-cols-2 divide-x divide-white/10 border-t border-white/10 pt-4 rtl:divide-x-reverse", paused && "opacity-70")}>
        <div className="px-2 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-white/60">{t("running.metrics.duration")}</p>
          <p className="mt-1 font-mono text-4xl font-black tabular-nums sm:text-5xl" dir="ltr">
            {formatDuration(times.activeMs)}
          </p>
          <p className="mt-0.5 text-[11px] text-white/50">
            {t("running.live.elapsed", { time: formatDuration(times.elapsedMs) })}
          </p>
        </div>
        <div className="px-2 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-white/60">{secondPace.label}</p>
          <p className="mt-1 font-mono text-4xl font-black tabular-nums sm:text-5xl" dir="ltr">
            {secondPace.value}
            {secondPace.value !== NO_VALUE && <span className="ms-1 text-base font-bold text-white/60">/km</span>}
          </p>
          {secondPace.reason && <p className="mt-0.5 text-[11px] text-white/50">{secondPace.reason}</p>}
        </div>
      </div>
    </section>
  );
}

function Tile({ label, value, unit, note, noteTone = "muted" }: { label: string; value: string; unit?: string; note?: ReactNode; noteTone?: "muted" | "warn" }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800/60">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 flex items-baseline gap-1 text-slate-900 dark:text-white" dir="ltr">
        <span className="font-mono text-2xl font-black tabular-nums">{value}</span>
        {unit && value !== NO_VALUE && <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">{unit}</span>}
      </p>
      {note && (
        <p className={cn("mt-1 text-[11px] leading-snug", noteTone === "warn" ? "text-amber-700 dark:text-amber-400" : "text-slate-500 dark:text-slate-400")}>
          {note}
        </p>
      )}
    </div>
  );
}

/** Second rank: average pace, calories, steps, cadence. Each "—" comes with its reason. */
export function LiveSecondaryMetrics({ snapshot, summary }: { snapshot: RunTrackerSnapshot; summary: RunSummary }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const platform = useNativePlatform();
  const treadmill = snapshot.config?.mode === "treadmill";

  const kcal = kcalParts(summary.calories.activeKcal, locale);
  const caloriesNote =
    summary.calories.status === "unavailable"
      ? summary.calories.reason === "no_weight"
        ? t("running.live.kcal_no_weight")
        : t("running.live.kcal_no_speed")
      : summary.calories.status === "partial"
        ? t("running.live.kcal_partial")
        : t("running.live.kcal_estimated");

  const stepsState = snapshot.steps.state;
  let stepsNote: string;
  if (summary.steps.source === "motion") stepsNote = t(runningTextKey("running.live.steps_motion", platform));
  else if (summary.steps.source === "native") stepsNote = t("running.live.steps_native");
  else if (summary.steps.source === "distance_estimate") stepsNote = t("running.live.steps_from_distance");
  else if (stepsState === "denied") stepsNote = t("running.live.steps_denied");
  else if (stepsState === "needs_permission") stepsNote = t("running.live.steps_needs_permission");
  else if (stepsState === "unavailable") stepsNote = t("running.live.steps_unavailable");
  else if (stepsState === "active") stepsNote = t("running.live.steps_waiting");
  else stepsNote = t("running.live.steps_off");

  // One definition per tile, never a silent switch between the current cadence and the run average
  const cadence = liveCadenceView({ phase: snapshot.phase, stepsState, currentSpm: snapshot.cadenceSpm, steps: summary.steps });
  const cadenceLabel =
    cadence.kind === "current"
      ? t("running.metrics.cadence_current")
      : cadence.kind === "average_estimate"
        ? t("running.metrics.cadence_average")
        : t("running.metrics.cadence");
  const cadenceReason =
    cadence.reason === "paused"
      ? t("running.live.pace_paused")
      : cadence.reason === "no_rhythm"
        ? t("running.live.cadence_no_rhythm")
        : cadence.reason === "not_enough"
          ? t("running.live.pace_not_enough")
          : cadence.reason === "no_data"
            ? t("running.live.cadence_unavailable")
            : null;
  const cadenceLines = [
    cadenceReason,
    cadence.kind === "average_estimate" ? t("running.live.cadence_from_distance") : null,
    cadence.averageSpm !== null
      ? t("running.live.cadence_average_note", { cadence: `${formatCount(cadence.averageSpm, locale)} ${t("running.units.spm")}` })
      : null,
  ].filter((line): line is string => line !== null);

  return (
    <div className="grid grid-cols-2 gap-3">
      {!treadmill && (
        <Tile
          label={t("running.metrics.avg_pace")}
          note={summary.avgPaceSecPerKm === null ? t("running.live.pace_not_enough") : undefined}
          unit="/km"
          value={formatPace(summary.avgPaceSecPerKm)}
        />
      )}
      <Tile
        label={t("running.metrics.active_kcal")}
        note={caloriesNote}
        noteTone={summary.calories.status === "estimated" ? "muted" : "warn"}
        unit={kcal?.unit}
        value={kcal ? kcal.value : NO_VALUE}
      />
      <Tile label={t("running.metrics.steps")} note={stepsNote} value={formatCount(summary.steps.count, locale)} />
      <Tile
        label={cadenceLabel}
        note={
          cadenceLines.length > 0
            ? cadenceLines.map((line) => (
                <span className="block" key={line}>
                  {line}
                </span>
              ))
            : undefined
        }
        unit={t("running.units.spm")}
        value={formatCount(cadence.valueSpm, locale)}
      />
    </div>
  );
}
