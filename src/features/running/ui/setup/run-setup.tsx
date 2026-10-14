"use client";

import { useState } from "react";
import { ChevronRight, Footprints, History, Loader2, MapPin, Play } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { getRunTracker, RunTrackerError } from "../../service/run-tracker";
import { useRunRecoveryStore } from "../../service/run-recovery-store";
import { useProfileWeight, useSetupData } from "./use-setup-data";
import { StepLengthCard } from "./step-length-card";
import { StatusPanel, useLocationStatus, useStepSupport } from "./status-panel";
import { buildRunConfig } from "./setup-model";
import { SettingsToggles } from "./settings-toggles";
import { ModePicker } from "./mode-picker";
import { IntervalEditor } from "./interval-editor";
import { GoalEditor } from "./goal-editor";
import { AndroidWebChecklist } from "./android-web-checklist";
import { WebNotice } from "../web-notice";
import { useTrackerErrorText } from "../use-tracker-error-text";
import { primaryButtonClass } from "../styles";
import { runningHistoryHref } from "../running-paths";
import { askPedometerPermission, startWithMotionPermission } from "../motion-permission";
import { runningTextKey } from "../app-texts";
import { useAndroidWeb } from "../android-web";

import type { SessionOwner } from "./use-setup-data";
import type { SetupError } from "./setup-model";

import { useNativePlatform } from "@/shared/lib/native/use-native-app";
import { useAccess } from "@/features/billing/ui/use-access";
import { PremiumBadge, PremiumDialog } from "@/features/billing/ui/premium-lock";
import { Link } from "@/components/ui/link";

/**
 * Setup screen: kind of run, goal or interval plan, options, and what will be measured (GPS, steps, local save,
 * weight). An outdoor run then goes to the GPS acquisition (tracker.prepare); a treadmill run starts at once.
 */
export function RunSetup({ owner }: { owner: SessionOwner }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const errorText = useTrackerErrorText();
  const { prefs, setPrefs, prefsLoaded, stepLength, saveStepLength, storage } = useSetupData(owner);
  const weight = useProfileWeight(owner);
  const location = useLocationStatus();
  const stepSupport = useStepSupport();
  const platform = useNativePlatform();
  const androidWeb = useAndroidWeb();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Recording a run is a Premium feature; the history of the runs already recorded stays open to everyone
  const { premium } = useAccess();
  const [paywall, setPaywall] = useState(false);

  const built = buildRunConfig(prefs, { weightKg: weight.weightKg, stepLengthM: stepLength?.stepLengthM ?? null });
  const treadmill = prefs.mode === "treadmill";
  const gpsUnsupported = !treadmill && !location.support.supported;
  const storageUnavailable = storage === "unavailable";
  // The owner and the weight are copied into the run at the start: wait until they are known
  const loading = !owner.known || weight.status === "loading";
  const disabled = busy || loading || !built.ok || gpsUnsupported || storageUnavailable;
  const pedometer = stepSupport !== "checking" && stepSupport.pedometer !== null && stepSupport.pedometer.permission !== "denied";

  const setupErrors: Record<SetupError, string> = {
    distance_goal: t("running.setup.distance_invalid"),
    duration_goal: t("running.setup.duration_invalid"),
    intervals: t("running.setup.intervals_invalid"),
  };
  const blocker = !built.ok
    ? setupErrors[built.error]
    : gpsUnsupported
      ? t("running.setup.gps_blocked")
      : storageUnavailable
        ? t("running.setup.storage_blocked")
        : null;

  const onContinue = () => {
    if (disabled || !built.ok) return;
    if (!premium) {
      setPaywall(true);
      return;
    }
    const tracker = getRunTracker();
    const config = built.config;
    setError(null);
    setBusy(true);
    // Store app: the pedometer's dialog first, then the location's (one system dialog at a time); nothing to ask elsewhere
    const pedometerAsked = treadmill ? null : askPedometerPermission(config.settings.countSteps);
    const run: Promise<void> = treadmill
      ? // Inside the click: the motion permission (iOS) and the audio unlock need the user gesture
        startWithMotionPermission(config.settings.countSteps, async (motionPermission) => {
          await tracker.prepare(config, owner.ownerId);
          await tracker.start({ motionPermission });
        })
      : pedometerAsked
        ? pedometerAsked.then(() => tracker.prepare(config, owner.ownerId))
        : tracker.prepare(config, owner.ownerId);
    run
      .catch((reason: unknown) => {
        setError(errorText(reason));
        // A run is recording in another tab or window: the page shows it instead of the setup
        if (reason instanceof RunTrackerError && reason.code === "run_active_elsewhere") void useRunRecoveryStore.getState().refresh(owner.ownerId);
      })
      .finally(() => setBusy(false));
  };

  // The saved choices load in a few milliseconds: wait for them rather than flashing the defaults
  if (!prefsLoaded) {
    return (
      <div aria-busy className="flex min-h-[50vh] items-center justify-center">
        <Loader2 aria-hidden className="h-8 w-8 animate-spin text-amber-500" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#b45309] via-[#f59e0b] to-[#fbbf24] p-5 text-white shadow-lg sm:p-6">
        <Footprints aria-hidden className="absolute -bottom-6 -end-4 h-32 w-32 rotate-12 text-white/15" />
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{t("running.title")}</h1>
        <p className="mt-1 max-w-md text-sm leading-relaxed text-white/90">{t("running.subtitle")}</p>
        <Link
          className="relative mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-black/25 px-4 text-sm font-bold text-white !no-underline backdrop-blur transition hover:bg-black/35"
          href={runningHistoryHref(locale)}
        >
          <History aria-hidden className="h-4 w-4" />
          {t("running.nav.my_runs")}
          <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
        </Link>
      </header>

      <ModePicker onChange={(mode) => setPrefs((current) => ({ ...current, mode }))} value={prefs.mode} />

      {prefs.mode === "distance_goal" && (
        <GoalEditor
          distanceKm={prefs.distanceKm}
          durationMin={prefs.durationMin}
          kind="distance"
          onDistanceChange={(distanceKm) => setPrefs((current) => ({ ...current, distanceKm }))}
          onDurationChange={(durationMin) => setPrefs((current) => ({ ...current, durationMin }))}
        />
      )}
      {prefs.mode === "duration_goal" && (
        <GoalEditor
          distanceKm={prefs.distanceKm}
          durationMin={prefs.durationMin}
          kind="duration"
          onDistanceChange={(distanceKm) => setPrefs((current) => ({ ...current, distanceKm }))}
          onDurationChange={(durationMin) => setPrefs((current) => ({ ...current, durationMin }))}
        />
      )}
      {prefs.mode === "intervals" && (
        <IntervalEditor
          onChange={(update) => setPrefs((current) => ({ ...current, intervals: update(current.intervals) }))}
          value={prefs.intervals}
        />
      )}
      {treadmill && (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm leading-relaxed text-slate-700 dark:border-slate-600 dark:bg-slate-900/60 dark:text-slate-200">
          {stepLength ? t("running.setup.treadmill_with_steps") : t("running.setup.treadmill_explain")}
        </p>
      )}

      <SettingsToggles
        mode={prefs.mode}
        onChange={(patch) => setPrefs((current) => ({ ...current, settings: { ...current.settings, ...patch } }))}
        pedometer={pedometer}
        value={prefs.settings}
      />

      <StatusPanel
        countSteps={prefs.settings.countSteps}
        location={location}
        mode={prefs.mode}
        stepSupport={stepSupport}
        storage={storage}
        weight={weight}
      />

      <StepLengthCard onSave={saveStepLength} ownerId={owner.ownerId} ownerKnown={owner.known} value={stepLength} />

      {/* Chrome on Android: what keeps the run tracked, before the GPS starts (it holds the Android web notice) */}
      {!treadmill && (androidWeb ? <AndroidWebChecklist /> : <WebNotice />)}

      <div className="space-y-2 pb-2">
        {blocker && (
          <p className="text-center text-sm font-semibold text-rose-600 dark:text-rose-400" role="alert">
            {blocker}
          </p>
        )}
        {error && (
          <p className="text-center text-sm font-semibold text-rose-600 dark:text-rose-400" role="alert">
            {error}
          </p>
        )}
        <button className={primaryButtonClass} disabled={disabled} onClick={onContinue} type="button">
          {busy || loading ? (
            <Loader2 aria-hidden className="h-6 w-6 animate-spin" />
          ) : treadmill ? (
            <Play aria-hidden className="h-6 w-6 fill-current" />
          ) : (
            <MapPin aria-hidden className="h-6 w-6" />
          )}
          {loading ? t("running.setup.loading") : treadmill ? t("running.setup.start_treadmill") : t("running.setup.prepare_gps")}
          {!premium && !loading && <PremiumBadge />}
        </button>
        <PremiumDialog feature="gps" onOpenChange={setPaywall} open={paywall} />
        {!treadmill && location.support.supported && location.permission !== "granted" && location.permission !== "denied" && (
          <p className="text-center text-xs text-slate-500 dark:text-slate-400">{t(runningTextKey("running.setup.permission_next", platform))}</p>
        )}
      </div>
    </div>
  );
}
