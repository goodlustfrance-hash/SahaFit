"use client";

import { Flame, Timer } from "lucide-react";
import { useI18n } from "locales/client";

import { Stepper } from "./stepper";
import { chipClass, hintClass, legendClass, sectionClass } from "../styles";
import { useSecondsLabel } from "../labels";
import { HIIT_PRESETS, matchingPreset, rangesFor } from "../../model/settings";

import type { LucideIcon } from "lucide-react";
import type { HiitFormat, HiitSettings } from "../../model/types";
import type { HiitPresetId } from "../../model/settings";
import type { TimingField } from "./setup-model";

import { cn } from "@/shared/lib/utils";

interface FormatSectionProps {
  settings: HiitSettings;
  onFormat(format: HiitFormat): void;
  onPreset(preset: HiitPresetId): void;
  onTiming(field: TimingField, value: number): void;
}

function FormatCard({
  checked,
  hint,
  icon: Icon,
  label,
  onSelect,
}: {
  checked: boolean;
  hint: string;
  icon: LucideIcon;
  label: string;
  onSelect(): void;
}) {
  return (
    <button
      aria-pressed={checked}
      className={cn(
        "flex min-h-24 flex-1 flex-col items-start gap-1 rounded-2xl border-2 p-4 text-start transition",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500",
        checked
          ? "border-amber-500 bg-amber-500/10 shadow-md shadow-amber-500/10"
          : "border-slate-200 hover:border-amber-400 dark:border-slate-700",
      )}
      onClick={onSelect}
      type="button"
    >
      <span className="flex items-center gap-2">
        <Icon aria-hidden className={cn("h-5 w-5", checked ? "text-amber-500" : "text-slate-400")} />
        <span className="text-lg font-black text-slate-900 dark:text-white">{label}</span>
      </span>
      <span className="text-xs leading-snug text-slate-600 dark:text-slate-300">{hint}</span>
    </button>
  );
}

/** Format cards (Tabata / HIIT), HIIT presets, and the timing steppers. Tabata's 20/10/8 are shown, not editable. */
export function FormatSection({ settings, onFormat, onPreset, onTiming }: FormatSectionProps) {
  const t = useI18n();
  const seconds = useSecondsLabel();
  const ranges = rangesFor(settings.format);
  const preset = matchingPreset(settings);
  const count = (value: number) => String(value);
  const presetNames: Record<HiitPresetId, string> = {
    discovery: t("hiit.presets.discovery"),
    classic: t("hiit.presets.classic"),
    intense: t("hiit.presets.intense"),
    extreme: t("hiit.presets.extreme"),
  };

  return (
    <section aria-labelledby="hiit-format-legend" className={sectionClass}>
      <h2 className={legendClass} id="hiit-format-legend">
        {t("hiit.format.legend")}
      </h2>
      <div aria-labelledby="hiit-format-legend" className="flex gap-3" role="group">
        <FormatCard
          checked={settings.format === "tabata"}
          hint={t("hiit.format.tabata_hint")}
          icon={Timer}
          label={t("hiit.format.tabata")}
          onSelect={() => onFormat("tabata")}
        />
        <FormatCard
          checked={settings.format === "hiit"}
          hint={t("hiit.format.hiit_hint")}
          icon={Flame}
          label={t("hiit.format.hiit")}
          onSelect={() => onFormat("hiit")}
        />
      </div>

      {settings.format === "hiit" && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">{t("hiit.format.presets")}</p>
          <div className="-mx-1 flex flex-wrap gap-2 px-1">
            {HIIT_PRESETS.map((item) => (
              <button
                aria-pressed={preset === item.id}
                className={cn(chipClass(preset === item.id), "h-auto flex-col gap-0 py-1.5 leading-tight")}
                key={item.id}
                onClick={() => onPreset(item.id)}
                type="button"
              >
                <span>{presetNames[item.id]}</span>
                <span className="font-mono text-[11px] font-bold tabular-nums opacity-80" dir="ltr">
                  {item.workS}/{item.restS} × {item.rounds}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <h3 className="sr-only">{t("hiit.timing.legend")}</h3>
      <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-700/60">
        {settings.format === "hiit" ? (
          <>
            <Stepper
              format={seconds}
              label={t("hiit.timing.work")}
              onChange={(value) => onTiming("workS", value)}
              range={ranges.workS}
              value={settings.workS}
            />
            <Stepper
              format={seconds}
              label={t("hiit.timing.rest")}
              onChange={(value) => onTiming("restS", value)}
              range={ranges.restS}
              value={settings.restS}
            />
            <Stepper
              format={count}
              label={t("hiit.timing.rounds")}
              onChange={(value) => onTiming("rounds", value)}
              range={ranges.rounds}
              value={settings.rounds}
            />
          </>
        ) : (
          <p className={cn(hintClass, "pb-2")}>{t("hiit.timing.tabata_fixed")}</p>
        )}
        <Stepper
          format={count}
          label={t("hiit.timing.blocks")}
          onChange={(value) => onTiming("blocks", value)}
          range={ranges.blocks}
          value={settings.blocks}
        />
        {settings.blocks > 1 && (
          <Stepper
            format={seconds}
            label={t("hiit.timing.block_rest")}
            onChange={(value) => onTiming("blockRestS", value)}
            range={ranges.blockRestS}
            value={settings.blockRestS}
          />
        )}
      </div>
    </section>
  );
}
