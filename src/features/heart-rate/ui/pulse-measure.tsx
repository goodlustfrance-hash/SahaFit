"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Flashlight, Hand, HeartPulse, RotateCcw, X } from "lucide-react";
import { useI18n } from "locales/client";

import { bpmFromTaps, TAP_PULSE } from "../model/tap-pulse";
import { pulseWave } from "../model/pulse-signal";
import { createPulseMeasurement, EFFORT_MEASUREMENT, PULSE_MEASUREMENT } from "../model/pulse-measurement";
import { PulseCameraError, startPulseCamera } from "../lib/pulse-camera";
import { cameraErrorKey, torchOffKey } from "./pulse-texts";

import type { PulseProgress } from "../model/pulse-measurement";
import type { PulseCameraErrorCode } from "../lib/pulse-camera";

import { useNativePlatform } from "@/shared/lib/native/use-native-app";
import { useAccess } from "@/features/billing/ui/use-access";
import { PremiumBadge, PremiumDialog } from "@/features/billing/ui/premium-lock";

export type PulseKind = "rest" | "effort";
type Mode = "idle" | "camera" | "tap";
type Notice = { kind: "error"; code: PulseCameraErrorCode } | { kind: "failed" | "tap_irregular" | "tap_restart" } | null;

const WAVE_SECONDS = 4;
const UI_INTERVAL_MS = 80;

export const primaryButton =
  "flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-red-500 to-rose-600 px-4 font-bold text-white shadow-lg shadow-red-500/25 transition active:scale-[0.98] disabled:opacity-50 rtl:bg-gradient-to-l";
export const secondaryButton =
  "flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-gray-300 px-4 font-semibold text-gray-800 transition hover:border-red-400 active:scale-[0.98] dark:border-gray-600 dark:text-gray-100";

/** The pulse wave of the last seconds, as an SVG polyline (beats upwards: the red darkens at each beat). */
function wavePoints(values: readonly number[]): string {
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  return values.map((value, index) => `${((index / (values.length - 1)) * 100).toFixed(2)},${(((value - min) / range) * 36 + 2).toFixed(2)}`).join(" ");
}

/**
 * Measuring a pulse, at rest or right after an effort: with the camera and its flash (fingertip on the lens), tapped by
 * hand at each beat felt at the wrist, or typed in (from a watch).
 */
export function PulseMeasure({
  kind,
  value,
  isValid,
  onChange,
}: {
  kind: PulseKind;
  value: number | null;
  isValid: (bpm: number) => boolean;
  /** measured: from the camera or the taps (not typed). */
  onChange: (bpm: number | null, measured?: boolean) => void;
}) {
  const t = useI18n();
  const { premium } = useAccess();
  const platform = useNativePlatform();
  const [paywall, setPaywall] = useState(false);
  const [mode, setMode] = useState<Mode>("idle");
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<Notice>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [torch, setTorch] = useState(true);
  const [progress, setProgress] = useState<PulseProgress | null>(null);
  const [wave, setWave] = useState<number[]>([]);
  const [taps, setTaps] = useState<number[]>([]);
  const [typed, setTyped] = useState(value?.toString() ?? "");
  const videoRef = useRef<HTMLVideoElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const config = kind === "effort" ? EFFORT_MEASUREMENT : PULSE_MEASUREMENT;

  // A pulse measured, tapped or restored shows in the field (typing a partial value, which clears it, keeps the text)
  useEffect(() => {
    if (value !== null) setTyped(value.toString());
  }, [value]);

  // The camera runs while the mode is "camera": stopped (flash off) when the measurement ends, the page is hidden or left
  useEffect(() => {
    if (mode !== "camera") return;
    let cancelled = false;
    let finished = false;
    let stop: (() => void) | null = null;
    let lastUi = -Infinity;
    const measurement = createPulseMeasurement(config);
    setCameraReady(false);
    setProgress(null);
    setWave([]);

    const finish = (next: Notice, bpm: number | null) => {
      finished = true;
      if (bpm !== null) onChangeRef.current(bpm, true);
      setNotice(next);
      setMode("idle");
    };

    startPulseCamera({
      video: videoRef.current ?? undefined,
      onSamples: (samples) => {
        if (cancelled || finished) return;
        const step = measurement.update(samples);
        if (step.phase === "done" || step.phase === "failed") {
          finish(step.phase === "failed" ? { kind: "failed" } : null, step.bpm);
          return;
        }
        const now = samples[samples.length - 1].t;
        if (now - lastUi < UI_INTERVAL_MS) return;
        lastUi = now;
        setProgress(step);
        const recent = samples.filter((sample) => sample.t >= now - WAVE_SECONDS * 1000);
        setWave(step.phase === "no_finger" ? [] : pulseWave(recent).map((point) => -point));
      },
    })
      .then((camera) => {
        if (cancelled) return camera.stop();
        stop = camera.stop;
        setTorch(camera.torch);
        setCameraReady(true);
      })
      .catch((error: unknown) => {
        if (!cancelled) finish({ kind: "error", code: error instanceof PulseCameraError ? error.code : "generic" }, null);
      });

    const onVisibility = () => {
      if (document.hidden) setMode("idle");
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      stop?.();
    };
    // config only changes with the kind, and a new kind mounts a new measurer
     
  }, [mode, attempt]);

  const startCamera = () => {
    // The camera measure is a Premium feature; tapping and typing stay free
    if (!premium) {
      setPaywall(true);
      return;
    }
    setNotice(null);
    setMode("camera");
    setAttempt((count) => count + 1);
  };

  const startTap = () => {
    setNotice(null);
    setTaps([]);
    setMode("tap");
  };

  const tap = () => {
    const now = performance.now();
    const last = taps[taps.length - 1];
    if (last !== undefined && now - last > TAP_PULSE.maxGapMs) {
      setNotice({ kind: "tap_restart" });
      setTaps([now]);
      return;
    }
    const next = [...taps, now];
    if (next.length < TAP_PULSE.taps) {
      if (next.length === 1) setNotice(null);
      setTaps(next);
      return;
    }
    const result = bpmFromTaps(next);
    if (result.ok && isValid(result.bpm)) {
      onChange(result.bpm, true);
      setNotice(null);
      setMode("idle");
    } else {
      setNotice({ kind: "tap_irregular" });
      setTaps([]);
    }
  };

  const onTyped = (text: string) => {
    setTyped(text);
    const number = Number(text);
    onChange(text.trim() !== "" && Number.isInteger(number) && isValid(number) ? number : null);
  };

  const phase = progress?.phase ?? "no_finger";
  const longer = (progress?.progress ?? 0) >= 0.97;
  const status = !cameraReady
    ? t("heart_rate.starting")
    : phase === "no_finger"
      ? t("heart_rate.place_finger")
      : phase === "settling"
        ? t("heart_rate.settling")
        : longer
          ? t("heart_rate.measuring_longer")
          : t("heart_rate.measuring");
  const secondsLeft = Math.max(1, Math.ceil(((1 - (progress?.progress ?? 0)) * config.durationMs) / 1000));

  const noticeText =
    notice === null
      ? null
      : notice.kind === "error"
        ? t(cameraErrorKey(notice.code, platform))
        : notice.kind === "failed"
          ? t("heart_rate.failed")
          : t(`heart_rate.${notice.kind}`);

  return (
    <div>
      {mode === "camera" && (
        <div>
          <div className="flex items-center gap-4">
            <div className="relative h-20 w-20 flex-none overflow-hidden rounded-full bg-black ring-4 ring-red-500/40">
              <video aria-hidden className="h-full w-full object-cover" muted playsInline ref={videoRef} />
            </div>
            <div aria-live="polite" className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug text-gray-700 dark:text-gray-200">{status}</p>
              <p className="mt-1 flex items-baseline gap-2" dir="ltr">
                <span className="text-4xl font-black tabular-nums text-red-600 dark:text-red-400">{progress?.liveBpm ?? "--"}</span>
                <span className="text-sm text-gray-500 dark:text-gray-400">{t("heart_rate.unit")}</span>
              </p>
            </div>
          </div>

          <svg aria-hidden className="mt-4 h-12 w-full text-red-500" preserveAspectRatio="none" viewBox="0 0 100 40">
            <polyline
              fill="none"
              points={wavePoints(wave)}
              stroke="currentColor"
              strokeLinejoin="round"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          <div className="mt-2 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700" dir="ltr">
              <div
                className="h-full rounded-full bg-red-500 transition-[width] duration-200"
                style={{ width: `${(progress?.progress ?? 0) * 100}%` }}
              />
            </div>
            {phase === "measuring" && !longer && (
              <span className="text-xs font-semibold tabular-nums text-gray-500">{t("heart_rate.seconds_left", { seconds: secondsLeft })}</span>
            )}
          </div>

          {cameraReady && !torch && (
            <p className="mt-3 flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">
              <Flashlight aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
              {t(torchOffKey(platform))}
            </p>
          )}

          <button className={`${secondaryButton} mt-4`} onClick={() => setMode("idle")} type="button">
            <X aria-hidden className="h-5 w-5" />
            {t("heart_rate.stop")}
          </button>
        </div>
      )}

      {mode === "tap" && (
        <div className="text-center">
          <h3 className="font-bold text-gray-900 dark:text-white">{t("heart_rate.tap_title")}</h3>
          <p className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-300">{t("heart_rate.tap_help")}</p>
          <button
            aria-label={t("heart_rate.tap_button")}
            className="mx-auto mt-5 flex h-36 w-36 touch-manipulation select-none flex-col items-center justify-center rounded-full bg-gradient-to-br from-red-500 to-rose-600 text-white shadow-xl shadow-red-500/30 transition active:scale-95"
            onClick={tap}
            type="button"
          >
            <HeartPulse aria-hidden className="h-12 w-12" />
            <span className="mt-1 text-sm font-bold tabular-nums" dir="ltr">
              {t("heart_rate.tap_count", { count: taps.length, total: TAP_PULSE.taps })}
            </span>
          </button>
          <button className={`${secondaryButton} mt-5`} onClick={() => setMode("idle")} type="button">
            {t("heart_rate.cancel")}
          </button>
        </div>
      )}

      {noticeText && (
        <p className="mt-4 rounded-2xl bg-red-50 p-3 text-sm font-medium text-red-800 dark:bg-red-500/10 dark:text-red-200" role="alert">
          {noticeText}
        </p>
      )}

      {mode === "idle" && (
        <div className="mt-4 space-y-3">
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            {kind === "effort" ? t("heart_rate.effort_help") : t("heart_rate.rest_help")}
          </p>
          <button className={primaryButton} onClick={startCamera} type="button">
            {notice?.kind === "failed" ? <RotateCcw aria-hidden className="h-5 w-5" /> : <Camera aria-hidden className="h-5 w-5" />}
            {notice?.kind === "failed" ? t("heart_rate.retry") : t("heart_rate.camera_start")}
            {!premium && <PremiumBadge />}
          </button>
          <PremiumDialog feature="heart_live" onOpenChange={setPaywall} open={paywall} />
          <button className={secondaryButton} onClick={startTap} type="button">
            <Hand aria-hidden className="h-5 w-5" />
            {t("heart_rate.tap_start")}
          </button>
          <label className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm text-gray-600 dark:text-gray-300">
            <span>{kind === "effort" ? t("heart_rate.manual_label_effort") : t("heart_rate.manual_label")}</span>
            <span className="flex items-center gap-2">
              <input
                className="w-20 rounded-xl border border-gray-300 bg-white px-3 py-2 text-center text-base font-bold text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                inputMode="numeric"
                max={kind === "effort" ? 230 : 120}
                min={30}
                onChange={(event) => onTyped(event.target.value)}
                placeholder={kind === "effort" ? "140" : "60"}
                type="number"
                value={typed}
              />
              <span>{t("heart_rate.unit")}</span>
            </span>
          </label>
        </div>
      )}
    </div>
  );
}
