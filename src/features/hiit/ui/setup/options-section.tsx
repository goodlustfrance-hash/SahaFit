"use client";

import { Vibrate, Volume2, Waves } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { ToggleRow } from "./toggle-row";
import { chipClass, hintClass, legendClass, sectionClass } from "../styles";
import { useSecondsLabel } from "../labels";
import { COOLDOWN_OPTIONS_S, PREPARE_OPTIONS_S, WARMUP_OPTIONS_S } from "../../model/settings";

import type { HiitSettings } from "../../model/types";

import { cn } from "@/shared/lib/utils";
import { VoiceChooser } from "@/shared/lib/speech/voice-chooser";
import { speechLanguage } from "@/shared/lib/speech/speech";
import { useNativePlatform } from "@/shared/lib/native/use-native-app";

type OptionPatch = Partial<Pick<HiitSettings, "prepareS" | "warmupS" | "cooldownS" | "sound" | "voice" | "vibration">>;

function ChipRow({
  id,
  label,
  options,
  value,
  format,
  onSelect,
}: {
  id: string;
  label: string;
  options: readonly number[];
  value: number;
  format(value: number): string;
  onSelect(value: number): void;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200" id={id}>
        {label}
      </p>
      <div aria-labelledby={id} className="flex flex-wrap gap-2" role="group">
        {options.map((option) => (
          <button aria-pressed={value === option} className={chipClass(value === option)} key={option} onClick={() => onSelect(option)} type="button">
            <span dir="ltr">{format(option)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Countdown, guided warm-up and cool-down, and the cue toggles (each one remembered with the settings). With the voice
 * on, the voice chooser of this device (nothing when it has no voice for the language). No vibration toggle in the
 * iPhone app, where it would do nothing (WebKit has no Vibration API); the website keeps it, with its hint for iPhone
 * users.
 */
export function OptionsSection({ settings, onChange }: { settings: HiitSettings; onChange(patch: OptionPatch): void }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const seconds = useSecondsLabel();
  const iosApp = useNativePlatform() === "ios";

  return (
    <section aria-labelledby="hiit-options-legend" className={sectionClass}>
      <h2 className={legendClass} id="hiit-options-legend">
        {t("hiit.options.legend")}
      </h2>
      <div className="space-y-4">
        <ChipRow
          format={seconds}
          id="hiit-prepare-legend"
          label={t("hiit.options.prepare")}
          onSelect={(prepareS) => onChange({ prepareS })}
          options={PREPARE_OPTIONS_S}
          value={settings.prepareS}
        />
        <div>
          <ChipRow
            format={seconds}
            id="hiit-warmup-legend"
            label={t("hiit.options.warmup")}
            onSelect={(warmupS) => onChange({ warmupS })}
            options={WARMUP_OPTIONS_S}
            value={settings.warmupS}
          />
          <p className={cn(hintClass, "mt-2")}>{t("hiit.options.warmup_hint")}</p>
        </div>
        <ChipRow
          format={seconds}
          id="hiit-cooldown-legend"
          label={t("hiit.options.cooldown")}
          onSelect={(cooldownS) => onChange({ cooldownS })}
          options={COOLDOWN_OPTIONS_S}
          value={settings.cooldownS}
        />
      </div>

      <h3 className="mb-1 mt-5 text-sm font-semibold text-slate-700 dark:text-slate-200">{t("hiit.cues.legend")}</h3>
      <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
        <ToggleRow
          checked={settings.sound}
          hint={t("hiit.cues.sound_hint")}
          icon={Waves}
          label={t("hiit.cues.sound")}
          onChange={(sound) => onChange({ sound })}
        />
        <ToggleRow
          checked={settings.voice}
          hint={t("hiit.cues.voice_hint")}
          icon={Volume2}
          label={t("hiit.cues.voice")}
          onChange={(voice) => onChange({ voice })}
        />
        {settings.voice && (
          <VoiceChooser
            id="hiit-voice-choice"
            labels={{
              label: t("hiit.cues.voice_choice"),
              listen: t("hiit.cues.voice_listen"),
              sample: t("hiit.cues.voice_sample"),
              iosHint: t("hiit.cues.voice_ios_hint"),
              androidHint: t("hiit.cues.voice_android_hint"),
              androidSettingsHint: t("hiit.cues.voice_android_settings_hint"),
              previewFailed: t("hiit.cues.voice_preview_failed"),
              premium: t("hiit.cues.voice_premium"),
              enhanced: t("hiit.cues.voice_enhanced"),
              recommended: (name) => t("hiit.cues.voice_recommended", { name }),
              numbered: (language, number) => t("hiit.cues.voice_numbered", { language, number }),
              standard: (language) => t("hiit.cues.voice_standard", { language }),
              online: (name) => t("hiit.cues.voice_online", { name }),
            }}
            language={speechLanguage(locale)}
            locale={locale}
          />
        )}
        {!iosApp && (
          <ToggleRow
            checked={settings.vibration}
            hint={t("hiit.cues.vibration_hint")}
            icon={Vibrate}
            label={t("hiit.cues.vibration")}
            onChange={(vibration) => onChange({ vibration })}
          />
        )}
      </div>
    </section>
  );
}
