"use client";

import { Minus, Plus } from "lucide-react";
import { useI18n } from "locales/client";

import { iconButtonClass } from "../styles";

import type { SettingRange } from "../../model/settings";

interface StepperProps {
  label: string;
  value: number;
  range: SettingRange;
  /** Displayed value ("45 s", "1:30", "8"). */
  format(value: number): string;
  onChange(value: number): void;
}

/** Next value of a stepper: one step, clamped to the range (a value off the step grid moves to the grid first). */
function stepValue(value: number, range: SettingRange, direction: 1 | -1): number {
  const onGrid = direction === 1 ? Math.floor(value / range.step) * range.step : Math.ceil(value / range.step) * range.step;
  return Math.min(range.max, Math.max(range.min, onGrid + direction * range.step));
}

/**
 * − value + control with 48 px buttons. The value is an <output> announced politely (one change per tap), its digits
 * kept left-to-right in every locale.
 */
export function Stepper({ label, value, range, format, onChange }: StepperProps) {
  const t = useI18n();
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 py-1">
      <p className="min-w-0 text-sm font-semibold text-slate-800 dark:text-slate-100">{label}</p>
      <div className="flex flex-none items-center gap-2">
        <button
          aria-label={String(t("hiit.timing.decrease", { label }))}
          className={iconButtonClass}
          disabled={value <= range.min}
          onClick={() => onChange(stepValue(value, range, -1))}
          type="button"
        >
          <Minus aria-hidden className="h-5 w-5" />
        </button>
        <output
          aria-label={label}
          aria-live="polite"
          className="min-w-[4.5rem] text-center font-mono text-xl font-black tabular-nums text-slate-900 dark:text-white"
          dir="ltr"
        >
          {format(value)}
        </output>
        <button
          aria-label={String(t("hiit.timing.increase", { label }))}
          className={iconButtonClass}
          disabled={value >= range.max}
          onClick={() => onChange(stepValue(value, range, 1))}
          type="button"
        >
          <Plus aria-hidden className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
