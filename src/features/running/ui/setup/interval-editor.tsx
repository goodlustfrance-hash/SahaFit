"use client";

import { Minus, Plus } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import {
  COOLDOWN_PRESETS_MIN,
  intervalPlanFromDraft,
  MAX_SETUP_REPEATS,
  RECOVERY_DISTANCE_PRESETS_M,
  RECOVERY_TIME_PRESETS_S,
  WARMUP_PRESETS_MIN,
  WORK_DISTANCE_PRESETS_M,
  WORK_TIME_PRESETS_S,
} from "./setup-model";
import { chipClass, hintClass, legendClass, sectionClass } from "../styles";
import { formatTargetDistance, formatTargetTime } from "../format-ui";
import { expandPlan, isValidIntervalPlan } from "../../model/intervals";

import type { IntervalDraft, IntervalTargetKind } from "./setup-model";

import { cn } from "@/shared/lib/utils";

interface IntervalEditorProps {
  value: IntervalDraft;
  onChange(update: (draft: IntervalDraft) => IntervalDraft): void;
}

function KindSwitch({ value, onChange, label }: { value: IntervalTargetKind; onChange(kind: IntervalTargetKind): void; label: string }) {
  const t = useI18n();
  return (
    <div aria-label={label} className="inline-flex rounded-full bg-slate-100 p-1 dark:bg-slate-900" role="radiogroup">
      {(["time", "distance"] as const).map((kind) => (
        <button
          aria-checked={value === kind}
          className={cn(
            // 48 px touch target, like every control of the running screens
            "min-h-12 rounded-full px-4 text-sm font-semibold transition-colors",
            value === kind ? "bg-amber-500 text-amber-950 shadow" : "text-slate-600 dark:text-slate-300",
          )}
          key={kind}
          onClick={() => onChange(kind)}
          role="radio"
          type="button"
        >
          {kind === "time" ? t("running.intervals.by_time") : t("running.intervals.by_distance")}
        </button>
      ))}
    </div>
  );
}

function ChipRow<T extends number | null>({
  options,
  value,
  label,
  onSelect,
}: {
  options: readonly T[];
  value: T;
  label(option: T): string;
  onSelect(option: T): void;
}) {
  return (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {options.map((option) => (
        <button className={chipClass(option === value)} key={String(option)} onClick={() => onSelect(option)} type="button">
          <span dir="ltr">{label(option)}</span>
        </button>
      ))}
    </div>
  );
}

/** Warm-up, repeated work and recovery, cool-down. The runner sees the whole session summarised before starting. */
export function IntervalEditor({ value, onChange }: IntervalEditorProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const set = <K extends keyof IntervalDraft>(key: K, next: IntervalDraft[K]) => onChange((draft) => ({ ...draft, [key]: next }));

  const plan = intervalPlanFromDraft(value);
  const valid = isValidIntervalPlan(plan);
  const phaseCount = valid ? expandPlan(plan).length : 0;
  const workLabel = value.workKind === "time" ? formatTargetTime(value.workSeconds) : formatTargetDistance(value.workMeters, locale);
  const recoveryLabel =
    value.recoveryKind === "time" ? formatTargetTime(value.recoverySeconds) : formatTargetDistance(value.recoveryMeters, locale);
  const minutesLabel = (minutes: number | null) => (minutes === null ? t("running.intervals.none") : t("running.units.minutes", { n: minutes }));

  return (
    <section className={cn(sectionClass, "space-y-5")}>
      <div>
        <h2 className={legendClass}>{t("running.intervals.title")}</h2>
        <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
          <span dir="ltr">
            {value.warmupMin !== null && `${t("running.units.minutes", { n: value.warmupMin })} · `}
            {`${value.repeats} × (${workLabel} / ${recoveryLabel})`}
            {value.cooldownMin !== null && ` · ${t("running.units.minutes", { n: value.cooldownMin })}`}
          </span>
          <span className="mt-0.5 block text-xs font-normal text-amber-800/80 dark:text-amber-200/70">
            {t("running.intervals.phase_count", { count: phaseCount })}
          </span>
        </p>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">{t("running.intervals.warmup")}</p>
        <ChipRow label={minutesLabel} onSelect={(v) => set("warmupMin", v)} options={[null, ...WARMUP_PRESETS_MIN]} value={value.warmupMin} />
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t("running.intervals.work")}</p>
          <KindSwitch label={t("running.intervals.work")} onChange={(kind) => set("workKind", kind)} value={value.workKind} />
        </div>
        {value.workKind === "time" ? (
          <ChipRow label={(s) => formatTargetTime(s)} onSelect={(s) => set("workSeconds", s)} options={WORK_TIME_PRESETS_S} value={value.workSeconds} />
        ) : (
          <ChipRow
            label={(m) => formatTargetDistance(m, locale)}
            onSelect={(m) => set("workMeters", m)}
            options={WORK_DISTANCE_PRESETS_M}
            value={value.workMeters}
          />
        )}
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t("running.intervals.recovery")}</p>
          <KindSwitch label={t("running.intervals.recovery")} onChange={(kind) => set("recoveryKind", kind)} value={value.recoveryKind} />
        </div>
        {value.recoveryKind === "time" ? (
          <ChipRow
            label={(s) => formatTargetTime(s)}
            onSelect={(s) => set("recoverySeconds", s)}
            options={RECOVERY_TIME_PRESETS_S}
            value={value.recoverySeconds}
          />
        ) : (
          <ChipRow
            label={(m) => formatTargetDistance(m, locale)}
            onSelect={(m) => set("recoveryMeters", m)}
            options={RECOVERY_DISTANCE_PRESETS_M}
            value={value.recoveryMeters}
          />
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t("running.intervals.repeats")}</p>
        <div className="flex items-center gap-2">
          <button
            aria-label={t("running.intervals.fewer")}
            className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-300 text-slate-700 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200"
            disabled={value.repeats <= 1}
            onClick={() => set("repeats", Math.max(1, value.repeats - 1))}
            type="button"
          >
            <Minus aria-hidden className="h-5 w-5" />
          </button>
          <output aria-live="polite" className="w-12 text-center font-mono text-2xl font-black tabular-nums text-slate-900 dark:text-white" dir="ltr">
            {value.repeats}
          </output>
          <button
            aria-label={t("running.intervals.more")}
            className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-300 text-slate-700 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200"
            disabled={value.repeats >= MAX_SETUP_REPEATS}
            onClick={() => set("repeats", Math.min(MAX_SETUP_REPEATS, value.repeats + 1))}
            type="button"
          >
            <Plus aria-hidden className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">{t("running.intervals.cooldown")}</p>
        <ChipRow label={minutesLabel} onSelect={(v) => set("cooldownMin", v)} options={[null, ...COOLDOWN_PRESETS_MIN]} value={value.cooldownMin} />
      </div>

      <p className={hintClass}>{t("running.intervals.distance_hint")}</p>
    </section>
  );
}
