"use client";

import { useState } from "react";
import { Lock, Moon, PauseCircle, Volume2, VolumeX } from "lucide-react";
import { useI18n } from "locales/client";

import { getRunTracker } from "../../service/run-tracker";
import { autoPauseAvailable } from "../../model/auto-pause";
import { useRunAnnouncements } from "./use-run-announcements";
import { useBlackScreen } from "./use-black-screen";
import { RunControls } from "./run-controls";
import { GoalCard, IntervalCard } from "./progress-cards";
import { LiveNotices, ScreenState } from "./live-notices";
import { LiveSecondaryMetrics, LiveMetrics } from "./live-metrics";
import { LiveMapPanel } from "./live-map-panel";
import { useLiveTimes } from "./live-clock";
import { InterruptionBanner } from "./interruption-banner";
import { BlackScreen } from "./black-screen";
import { AcquisitionView } from "./acquisition-view";
import { useTrackerErrorText } from "../use-tracker-error-text";
import { useAndroidWeb, webNoticeKey } from "../android-web";

import type { RunTrackerSnapshot } from "../../service/run-tracker";

import { cn } from "@/shared/lib/utils";
import { useIsNativeApp } from "@/shared/lib/native/use-native-app";
import { useWorkoutSession } from "@/features/workout-builder";

interface QuickToggleProps {
  active: boolean;
  disabled?: boolean;
  icon: typeof Volume2;
  label: string;
  onClick(): void;
}

function QuickToggle({ active, disabled, icon: Icon, label, onClick }: QuickToggleProps) {
  return (
    <button
      aria-pressed={active}
      className={cn(
        "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl border px-3 text-sm font-semibold transition-colors disabled:opacity-50",
        active
          ? "border-amber-500 bg-amber-500/10 text-amber-800 dark:text-amber-300"
          : "border-slate-300 text-slate-600 dark:border-slate-600 dark:text-slate-300",
      )}
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <Icon aria-hidden className="h-4 w-4" />
      {label}
    </button>
  );
}

/** Entry of the black running screen (website): big, right under the numbers, black and gold like the screen it opens. */
function BlackScreenButton({ onClick }: { onClick(): void }) {
  const t = useI18n();
  return (
    <button
      className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-black px-4 py-3 text-start text-white shadow-lg ring-1 ring-amber-500/40 transition active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
      onClick={onClick}
      type="button"
    >
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-amber-500/15 text-amber-300">
        <Moon aria-hidden className="h-5 w-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base font-black">{t("running.black_screen.enter")}</span>
        <span className="text-xs leading-snug text-white/65">{t("running.black_screen.enter_hint")}</span>
      </span>
      <Lock aria-hidden className="h-5 w-5 flex-none text-amber-300/80" />
    </button>
  );
}

/**
 * The run in progress: GPS acquisition before the start, then the live metrics, progress, controls and map.
 * Once the finish is stored the tracker phase becomes "finished" and RunningScreen opens the summary.
 * On the website, a browser stops the GPS with the screen: the black screen keeps it on safely (entered from its
 * button, or by itself after a while without a touch on a phone), and a banner tells what an interruption cost.
 */
export function LiveRunScreen({ snapshot }: { snapshot: RunTrackerSnapshot }) {
  const t = useI18n();
  // The store app keeps the GPS on with the screen locked: the limit of the web version is not for it
  const inApp = useIsNativeApp();
  const errorText = useTrackerErrorText();
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const { isWorkoutActive } = useWorkoutSession();
  useRunAnnouncements();
  const times = useLiveTimes(snapshot.summary);
  const androidWeb = useAndroidWeb();
  const blackScreen = useBlackScreen(snapshot.phase, inApp);

  if (snapshot.phase === "acquiring" || snapshot.phase === "preparing") return <AcquisitionView snapshot={snapshot} />;

  const { summary, config } = snapshot;
  if (!summary || !config || !times) return null;
  const tracker = getRunTracker();
  const treadmill = config.mode === "treadmill";

  const finish = () => {
    if (finishing) return;
    setFinishing(true);
    setFinishError(null);
    // After a failed write the tracker keeps retrying on its own; holding the button again retries at once
    tracker.finish().catch((reason: unknown) => {
      setFinishError(errorText(reason));
      setFinishing(false);
    });
  };

  return (
    <div className="space-y-4">
      {snapshot.interruption && (
        <InterruptionBanner androidWeb={androidWeb} interruption={snapshot.interruption} onDismiss={() => tracker.dismissInterruption()} />
      )}

      <LiveMetrics snapshot={snapshot} summary={summary} times={times} />

      {blackScreen.available && <BlackScreenButton onClick={blackScreen.enter} />}

      {config.goal && snapshot.goal && <GoalCard config={config} goal={snapshot.goal} />}
      {config.intervals && snapshot.intervals && (
        <IntervalCard
          config={config}
          gpsDistance={summary.distanceSource === "gps"}
          onNextPhase={() => tracker.nextPhase().catch(() => undefined)}
          progress={snapshot.intervals}
        />
      )}

      <LiveNotices snapshot={snapshot} />

      {finishError && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-100" role="alert">
          <p className="font-bold">{t("running.live.finish_failed")}</p>
          <p className="mt-1">{finishError}</p>
        </div>
      )}

      <LiveSecondaryMetrics snapshot={snapshot} summary={summary} />

      <div className="flex gap-3">
        <QuickToggle
          active={config.settings.voice}
          icon={config.settings.voice ? Volume2 : VolumeX}
          label={t("running.settings.voice")}
          onClick={() => tracker.updateSettings({ voice: !config.settings.voice })}
        />
        {autoPauseAvailable(config.mode) && (
          <QuickToggle
            active={config.settings.autoPause}
            icon={PauseCircle}
            label={t("running.settings.auto_pause")}
            onClick={() => tracker.updateSettings({ autoPause: !config.settings.autoPause })}
          />
        )}
      </div>

      {!treadmill && <LiveMapPanel laps={summary.laps} snapshot={snapshot} />}

      <ScreenState snapshot={snapshot} />
      {!treadmill && !inApp && (
        <p className="px-2 text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t(webNoticeKey(androidWeb))}</p>
      )}

      {/* Last in the flow and sticky: always visible above the bottom navigation, whatever the scroll */}
      <RunControls
        finishing={finishing}
        onFinish={finish}
        onLap={() => tracker.lap()}
        onPause={() => tracker.pause()}
        onResume={() => tracker.resume()}
        phase={snapshot.phase}
        raised={isWorkoutActive}
      />

      {blackScreen.locked && (
        <BlackScreen onTouch={blackScreen.touched} onUnlock={blackScreen.unlock} snapshot={snapshot} summary={summary} times={times} />
      )}
    </div>
  );
}
