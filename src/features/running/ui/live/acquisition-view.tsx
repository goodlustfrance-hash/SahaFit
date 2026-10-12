"use client";

import { useState } from "react";
import { CheckCircle2, Gauge, Loader2, MapPinOff, Play, Satellite, X } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { ScreenState } from "./live-notices";
import { GpsChip, useSignalLabel } from "./gps-chip";
import { WebNotice } from "../web-notice";
import { useTrackerErrorText } from "../use-tracker-error-text";
import { primaryButtonClass, secondaryButtonClass } from "../styles";
import { RunMap } from "../run-map";
import { startWithMotionPermission } from "../motion-permission";
import { formatAccuracy } from "../format-ui";
import { locationDeniedHelpKey } from "../app-texts";
import { ACQUISITION_HIDDEN_MAX_MS, ACQUISITION_MAX_MS, getRunTracker } from "../../service/run-tracker";
import { DEFAULT_ENGINE_CONFIG } from "../../model/config";
import { wholeMinutes } from "./acquisition-limit";

import type { RunTrackerSnapshot } from "../../service/run-tracker";

import { cn } from "@/shared/lib/utils";
import { useNativePlatform } from "@/shared/lib/native/use-native-app";

const EMPTY_POINTS: ReadonlyArray<{ lat: number; lon: number; segment: number }> = [];

/**
 * Between the setup and the start: the GPS is listening, nothing is recorded yet. The runner sees the signal, its
 * accuracy and when the position is stable, then starts (or starts anyway, warned that the beginning may be less
 * precise). A treadmill run ("preparing") only waits for the start.
 */
export function AcquisitionView({ snapshot }: { snapshot: RunTrackerSnapshot }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const signalLabel = useSignalLabel();
  const errorText = useTrackerErrorText();
  const platform = useNativePlatform();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const config = snapshot.config;
  const treadmill = config?.mode === "treadmill";
  const { signal, accuracyM } = snapshot.signal;
  const blocked = snapshot.error === "gps_denied" || snapshot.error === "gps_unsupported";
  const ready = treadmill || snapshot.acquisition.ready;
  const required = DEFAULT_ENGINE_CONFIG.acquisitionFixes;

  const start = () => {
    if (!config || busy || blocked) return;
    const tracker = getRunTracker();
    setBusy(true);
    setError(null);
    // Synchronously inside the click: motion permission (iOS) and audio unlock need the user gesture
    startWithMotionPermission(config.settings.countSteps, (motionPermission) => tracker.start({ motionPermission }))
      .catch((reason: unknown) => setError(errorText(reason)))
      .finally(() => setBusy(false));
  };

  const retry = () => {
    if (!config) return;
    setError(null);
    getRunTracker()
      .prepare(config, snapshot.ownerId)
      .catch((reason: unknown) => setError(errorText(reason)));
  };

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-slate-900 to-black p-5 text-white shadow-xl">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#b45309] via-[#f59e0b] to-[#fbbf24]" />
        <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-300">{t("running.acquisition.title")}</p>

        {treadmill ? (
          <div className="mt-4 flex items-center gap-4">
            <span className="flex h-16 w-16 flex-none items-center justify-center rounded-full bg-amber-500 text-amber-950">
              <Gauge aria-hidden className="h-8 w-8" />
            </span>
            <div>
              <p className="text-xl font-black">{t("running.acquisition.treadmill_ready")}</p>
              <p className="text-sm text-white/70">{t("running.acquisition.treadmill_hint")}</p>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-4">
            <span
              className={cn(
                "relative flex h-16 w-16 flex-none items-center justify-center rounded-full",
                blocked ? "bg-rose-500/20 text-rose-300" : ready ? "bg-emerald-500 text-white" : "bg-white/10 text-amber-300",
              )}
            >
              {!blocked && !ready && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-amber-400/20" />}
              {blocked ? (
                <MapPinOff aria-hidden className="h-8 w-8" />
              ) : ready ? (
                <CheckCircle2 aria-hidden className="h-8 w-8" />
              ) : (
                <Satellite aria-hidden className="h-8 w-8" />
              )}
            </span>
            <div className="min-w-0">
              <p aria-live="polite" className="text-xl font-black leading-tight">
                {blocked ? signalLabel(signal) : ready ? t("running.acquisition.ready") : t("running.acquisition.searching")}
              </p>
              <p className="mt-1 text-sm text-white/70">
                {blocked
                  ? t("running.acquisition.blocked_hint")
                  : ready
                    ? t("running.acquisition.ready_hint")
                    : t("running.acquisition.searching_hint")}
              </p>
            </div>
          </div>
        )}

        {!treadmill && !blocked && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
            <GpsChip accuracyM={accuracyM} signal={signal} />
            <div className="flex items-center gap-2" title={t("running.acquisition.stable_fixes", { n: snapshot.acquisition.stableFixes, total: required })}>
              <span className="text-xs text-white/60">{t("running.acquisition.stability")}</span>
              <span aria-hidden className="flex gap-1">
                {Array.from({ length: required }, (_, index) => (
                  <span className={cn("h-2.5 w-6 rounded-full", index < snapshot.acquisition.stableFixes ? "bg-emerald-400" : "bg-white/15")} key={index} />
                ))}
              </span>
              <span className="sr-only">{t("running.acquisition.stable_fixes", { n: snapshot.acquisition.stableFixes, total: required })}</span>
            </div>
            {accuracyM !== null && (
              <p className="w-full text-xs text-white/60">
                {t("running.acquisition.accuracy")} <span dir="ltr">{formatAccuracy(accuracyM, locale)}</span>
              </p>
            )}
          </div>
        )}
      </section>

      {snapshot.error === "gps_denied" && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-100" role="alert">
          <p className="font-bold">{t("running.live.gps_denied_title")}</p>
          <p className="mt-1 leading-relaxed">{t(locationDeniedHelpKey(platform))}</p>
          <button className={cn(secondaryButtonClass, "mt-3 w-full border-rose-300 dark:border-rose-500/40")} onClick={retry} type="button">
            {t("running.acquisition.retry")}
          </button>
        </div>
      )}
      {snapshot.error === "gps_unavailable" && (
        <p className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
          {t("running.live.gps_unavailable_help")}
        </p>
      )}

      {!treadmill && !blocked && (
        <RunMap className="h-56" current={snapshot.lastPosition} follow interactive={false} points={EMPTY_POINTS} />
      )}

      {!treadmill && <WebNotice compact />}
      {/* The screen is already kept on while the GPS looks for the signal (a phone that sleeps stops a browser's GPS) */}
      {!treadmill && <ScreenState snapshot={snapshot} />}

      <div className="space-y-2">
        {error && (
          <p className="text-center text-sm font-semibold text-rose-600 dark:text-rose-400" role="alert">
            {error}
          </p>
        )}
        <button className={primaryButtonClass} disabled={busy || blocked || !config} onClick={start} type="button">
          {busy ? <Loader2 aria-hidden className="h-6 w-6 animate-spin" /> : <Play aria-hidden className="h-6 w-6 fill-current" />}
          {ready ? t("running.acquisition.start") : t("running.acquisition.start_anyway")}
        </button>
        {!ready && !blocked && <p className="text-center text-xs text-slate-500 dark:text-slate-400">{t("running.acquisition.start_anyway_hint")}</p>}
        <button className={cn(secondaryButtonClass, "w-full")} disabled={busy} onClick={() => getRunTracker().cancelPreparation()} type="button">
          <X aria-hidden className="h-5 w-5" />
          {t("running.acquisition.cancel")}
        </button>
        {!treadmill && (
          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
            {t("running.acquisition.auto_stop", {
              duration: t("running.units.minutes", { n: wholeMinutes(ACQUISITION_MAX_MS) }),
              hidden: t("running.units.minutes", { n: wholeMinutes(ACQUISITION_HIDDEN_MAX_MS) }),
            })}
          </p>
        )}
      </div>
    </div>
  );
}
