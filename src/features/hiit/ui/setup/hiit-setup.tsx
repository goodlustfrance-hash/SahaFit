"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight, Clock, History, Play, Zap } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { getHiitController, HiitControllerError } from "../../service/hiit-controller";
import { formatClock } from "../../model/format";
import { WeightLine } from "./weight-line";
import { useHiitSetup } from "./use-hiit-setup";
import {
  changeFormat,
  changeLevel,
  changeLowImpact,
  changeMode,
  changeOption,
  changePreset,
  changeTiming,
  hasFullMoveList,
  plannedTotals,
  regenerateMoves,
  swapMove,
  toggleEquipment,
} from "./setup-model";
import { OptionsSection } from "./options-section";
import { MovesSection } from "./moves-section";
import { FormatSection } from "./format-section";
import { HiitWebNotice } from "../web-notice";
import { primaryButtonClass, secondaryButtonClass } from "../styles";
import { catalogSnapshot } from "../move-media";
import { useHiitMedia } from "../hiit-media-context";

import type { RunTrackerPhase } from "@/features/running/service/run-tracker";
import type { HiitSettings } from "../../model/types";
import type { ProfileWeight } from "./weight-line";

import { cn } from "@/shared/lib/utils";
import { useRunTracker } from "@/features/running/service/use-run-tracker";

/** Phases of a run being recorded by the running module: both would share the speech synthesis and the screen. */
const RUN_IN_PROGRESS: ReadonlySet<RunTrackerPhase> = new Set(["recording", "paused", "finishing"]);

interface HiitSetupProps {
  /** Settings of a past session to repeat (?repeat=<id>); null opens the last settings. */
  preset: HiitSettings | null;
  weight: ProfileWeight;
}

/**
 * Setup screen: format and timing, level, equipment and moves, options, the planned duration, whether calories will be
 * estimated, the web limits, and the Start button. Start calls the controller synchronously inside the tap: sound,
 * speech and the wake lock are only allowed from a user gesture.
 */
export function HiitSetup({ preset, weight }: HiitSetupProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const media = useHiitMedia();
  const tracker = useRunTracker();
  const { settings, update } = useHiitSetup(preset);
  const [askRunConfirm, setAskRunConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totals = plannedTotals(settings);
  const startable = hasFullMoveList(settings);
  const runInProgress = RUN_IN_PROGRESS.has(tracker.phase);

  const start = () => {
    setError(null);
    setAskRunConfirm(false);
    try {
      getHiitController().start(settings, catalogSnapshot(settings.moves, media));
    } catch (reason) {
      if (reason instanceof HiitControllerError) setError(reason.code === "run_active" ? t("hiit.start.run_active") : t("hiit.start.not_startable"));
      else setError(t("hiit.start.error"));
    }
  };

  const onStart = () => {
    if (!startable) {
      setError(t("hiit.start.not_startable"));
      return;
    }
    // A run is being recorded: say what sharing the voice means before starting (the next tap starts)
    if (runInProgress) {
      setAskRunConfirm(true);
      return;
    }
    start();
  };

  return (
    <div className="space-y-4">
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#b45309] via-[#f59e0b] to-[#fbbf24] p-5 text-white shadow-lg rtl:bg-gradient-to-bl sm:p-6">
        <Zap aria-hidden className="absolute -bottom-6 -end-4 h-32 w-32 rotate-12 text-white/15" />
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{t("hiit.title")}</h1>
        <p className="mt-1 max-w-md text-sm leading-relaxed text-white/90">{t("hiit.subtitle")}</p>
        <Link
          className="relative mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-black/25 px-4 text-sm font-bold text-white !no-underline backdrop-blur transition hover:bg-black/35"
          href={`/${locale}/profile`}
        >
          <History aria-hidden className="h-4 w-4" />
          {t("hiit.summary.history")}
          <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
        </Link>
      </header>

      <FormatSection
        onFormat={(format) => update((current, seed, memory) => changeFormat(current, format, memory, seed))}
        onPreset={(presetId) => update((current, seed) => changePreset(current, presetId, seed))}
        onTiming={(field, value) => update((current, seed) => changeTiming(current, field, value, seed))}
        settings={settings}
      />

      <MovesSection
        onEquipment={(equipment) => update((current, seed) => toggleEquipment(current, equipment, seed))}
        onLevel={(level) => update((current, seed) => changeLevel(current, level, seed))}
        onLowImpact={(lowImpact) => update((current, seed) => changeLowImpact(current, lowImpact, seed))}
        onMode={(mode) => update((current, seed) => changeMode(current, mode, seed))}
        onRegenerate={() => update((current, seed) => regenerateMoves(current, seed))}
        onSwap={(index, key) => update((current) => swapMove(current, index, key))}
        settings={settings}
      />

      <OptionsSection onChange={(patch) => update((current) => changeOption(current, patch))} settings={settings} />

      <WeightLine weight={weight} />

      <HiitWebNotice />

      <div className="space-y-3 pb-2">
        <p className="flex items-center justify-center gap-2 text-center text-sm font-semibold text-slate-700 dark:text-slate-200">
          <Clock aria-hidden className="h-4 w-4 flex-none text-amber-500" />
          <span>
            {t("hiit.total.duration", { total: formatClock(totals.totalMs) })} · {t("hiit.total.effort", { effort: formatClock(totals.workMs) })}
          </span>
        </p>
        {totals.long && (
          <p className="text-center text-sm font-semibold text-amber-700 dark:text-amber-400" role="status">
            {t("hiit.total.long_warning")}
          </p>
        )}
        {error && (
          <p className="text-center text-sm font-semibold text-rose-600 dark:text-rose-400" role="alert">
            {error}
          </p>
        )}
        {askRunConfirm && runInProgress ? (
          <div className="space-y-3 rounded-2xl border border-amber-400/60 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-500/10" role="alertdialog">
            <p className="flex gap-2 text-sm font-semibold leading-relaxed text-amber-950 dark:text-amber-100">
              <AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 flex-none text-amber-600 dark:text-amber-400" />
              {t("hiit.start.running_warning")}
            </p>
            <button className={primaryButtonClass} onClick={start} type="button">
              <Play aria-hidden className="h-6 w-6 fill-current" />
              {t("hiit.start.start_anyway")}
            </button>
            <button className={cn(secondaryButtonClass, "w-full")} onClick={() => setAskRunConfirm(false)} type="button">
              {t("hiit.start.cancel")}
            </button>
          </div>
        ) : (
          <button className={primaryButtonClass} disabled={!startable} onClick={onStart} type="button">
            <Play aria-hidden className="h-6 w-6 fill-current" />
            {t("hiit.start.button")}
          </button>
        )}
      </div>
    </div>
  );
}
