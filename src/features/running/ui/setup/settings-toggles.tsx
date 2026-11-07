"use client";

import { Flag, Footprints, PauseCircle, Smartphone, Vibrate, Volume2 } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { legendClass, sectionClass } from "../styles";
import { runningTextKey } from "../app-texts";
import { autoPauseAvailable } from "../../model/auto-pause";

import type { LucideIcon } from "lucide-react";
import type { RunMode, RunSettings } from "../../model/types";

import { cn } from "@/shared/lib/utils";
import { VoiceChooser } from "@/shared/lib/speech/voice-chooser";
import { speechLanguage } from "@/shared/lib/speech/speech";
import { useNativePlatform } from "@/shared/lib/native/use-native-app";

interface SettingsTogglesProps {
  mode: RunMode;
  value: RunSettings;
  /** The store app counts with the phone's pedometer (allowed, or asked at the next step). */
  pedometer?: boolean;
  onChange(patch: Partial<RunSettings>): void;
}

interface ToggleRowProps {
  checked: boolean;
  disabled?: boolean;
  hint: string;
  icon: LucideIcon;
  label: string;
  onChange(checked: boolean): void;
}

export function ToggleRow({ checked, disabled = false, hint, icon: Icon, label, onChange }: ToggleRowProps) {
  return (
    <label className={cn("flex min-h-14 cursor-pointer items-center gap-3 py-2", disabled && "cursor-not-allowed opacity-50")}>
      <Icon aria-hidden className={cn("h-5 w-5 flex-none", checked && !disabled ? "text-amber-500" : "text-slate-400")} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-slate-900 dark:text-white">{label}</span>
        <span className="block text-xs leading-snug text-slate-500 dark:text-slate-400">{hint}</span>
      </span>
      <input
        checked={checked && !disabled}
        className="toggle toggle-warning flex-none"
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
    </label>
  );
}

/**
 * Options of the run. Automatic pause and laps need GPS: they are off (and explained) for a treadmill run. The
 * automatic pause is also off (and explained) in an interval session, where it would freeze a standing recovery. With
 * the announcements on, the voice chooser of this device (nothing when it has no voice for the language).
 */
export function SettingsToggles({ mode, value, pedometer = false, onChange }: SettingsTogglesProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const platform = useNativePlatform();
  const noGps = mode === "treadmill";
  const autoPauseHint = noGps
    ? t("running.settings.needs_gps")
    : autoPauseAvailable(mode)
      ? t("running.settings.auto_pause_hint")
      : t("running.settings.auto_pause_intervals");

  return (
    <section className={sectionClass}>
      <h2 className={legendClass}>{t("running.settings.title")}</h2>
      <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
        <ToggleRow
          checked={value.autoPause}
          disabled={!autoPauseAvailable(mode)}
          hint={autoPauseHint}
          icon={PauseCircle}
          label={t("running.settings.auto_pause")}
          onChange={(checked) => onChange({ autoPause: checked })}
        />
        <ToggleRow
          checked={value.autoLapMeters !== null}
          disabled={noGps}
          hint={noGps ? t("running.settings.needs_gps") : t("running.settings.auto_lap_hint")}
          icon={Flag}
          label={t("running.settings.auto_lap")}
          onChange={(checked) => onChange({ autoLapMeters: checked ? 1000 : null })}
        />
        <ToggleRow
          checked={value.voice}
          hint={t("running.settings.voice_hint")}
          icon={Volume2}
          label={t("running.settings.voice")}
          onChange={(checked) => onChange({ voice: checked })}
        />
        {value.voice && (
          <VoiceChooser
            id="running-voice-choice"
            labels={{
              label: t("running.settings.voice_choice"),
              listen: t("running.settings.voice_listen"),
              sample: t("running.settings.voice_sample"),
              iosHint: t("running.settings.voice_ios_hint"),
              androidHint: t("running.settings.voice_android_hint"),
              androidSettingsHint: t("running.settings.voice_android_settings_hint"),
              previewFailed: t("running.settings.voice_preview_failed"),
              premium: t("running.settings.voice_premium"),
              enhanced: t("running.settings.voice_enhanced"),
              recommended: (name) => t("running.settings.voice_recommended", { name }),
              numbered: (language, number) => t("running.settings.voice_numbered", { language, number }),
              standard: (language) => t("running.settings.voice_standard", { language }),
              online: (name) => t("running.settings.voice_online", { name }),
            }}
            language={speechLanguage(locale)}
            locale={locale}
          />
        )}
        <ToggleRow
          checked={value.vibrate}
          hint={t("running.settings.vibrate_hint")}
          icon={Vibrate}
          label={t("running.settings.vibrate")}
          onChange={(checked) => onChange({ vibrate: checked })}
        />
        <ToggleRow
          checked={value.keepScreenOn}
          hint={t(runningTextKey("running.settings.keep_screen_on_hint", platform))}
          icon={Smartphone}
          label={t("running.settings.keep_screen_on")}
          onChange={(checked) => onChange({ keepScreenOn: checked })}
        />
        <ToggleRow
          checked={value.countSteps}
          hint={pedometer ? t("running.pedometer.count_steps_hint") : t("running.settings.count_steps_hint")}
          icon={Footprints}
          label={t("running.settings.count_steps")}
          onChange={(checked) => onChange({ countSteps: checked })}
        />
      </div>
    </section>
  );
}
