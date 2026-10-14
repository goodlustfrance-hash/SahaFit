"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Database, Flame, Footprints, MapPin } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { legendClass, secondaryButtonClass, sectionClass } from "../styles";
import { formatNumber } from "../format-ui";
import { locationDeniedHelpKey, runningTextKey } from "../app-texts";
import { getStepProvider } from "../../service/step-provider";
import { getLocationProvider } from "../../service/location-provider";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { PedometerStatus, StepSupport } from "../../service/step-provider";
import type { LocationPermission, LocationSupport } from "../../service/location-provider";
import type { RunMode } from "../../model/types";
import type { LocalStorageStatus, WeightStatus } from "./use-setup-data";

import { cn } from "@/shared/lib/utils";
import { useNativePlatform } from "@/shared/lib/native/use-native-app";

type Tone = "ok" | "info" | "warn" | "error" | "muted";

const TONE_DOT: Record<Tone, string> = {
  ok: "bg-emerald-500",
  info: "bg-sky-500",
  warn: "bg-amber-500",
  error: "bg-rose-500",
  muted: "bg-slate-400",
};

interface StatusRowProps {
  icon: LucideIcon;
  label: string;
  tone: Tone;
  value: string;
  children?: ReactNode;
  /** Link that fixes the problem (sign in, complete the profile): a full 48 px button, never an inline text link. */
  action?: { href: string; label: string } | null;
}

function StatusRow({ icon: Icon, label, tone, value, children, action }: StatusRowProps) {
  return (
    <li className="flex gap-3 py-3">
      <span className="relative mt-0.5 flex h-9 w-9 flex-none items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
        <Icon aria-hidden className="h-5 w-5" />
        <span aria-hidden className={cn("absolute -end-0.5 -top-0.5 h-3 w-3 rounded-full ring-2 ring-white dark:ring-slate-800", TONE_DOT[tone])} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</span>
        <span className="block font-semibold text-slate-900 dark:text-white">{value}</span>
        {children && <span className="mt-1 block text-xs leading-relaxed text-slate-600 dark:text-slate-300">{children}</span>}
        {action && (
          <Link
            className={cn(secondaryButtonClass, "mt-2 inline-flex text-sm text-amber-800 !no-underline dark:text-amber-300")}
            href={action.href}
          >
            {action.label}
            <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
          </Link>
        )}
      </span>
    </li>
  );
}

export interface LocationStatus {
  support: LocationSupport;
  permission: LocationPermission | "checking";
}

/** Support and permission of the geolocation, read without prompting (Permissions API when available). */
export function useLocationStatus(): LocationStatus {
  const [status, setStatus] = useState<LocationStatus>({ support: { supported: true, reason: null }, permission: "checking" });

  useEffect(() => {
    let cancelled = false;
    let permissionStatus: PermissionStatus | null = null;
    const provider = getLocationProvider();
    const support = provider.support();
    const read = () =>
      provider.permission().then((permission) => {
        if (!cancelled) setStatus({ support, permission });
      });
    void read();
    // Follow a change made in the browser settings while the page is open
    if (support.supported && typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" as PermissionName })
        .then((result) => {
          if (cancelled) return;
          permissionStatus = result;
          result.onchange = () => void read();
        })
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
      if (permissionStatus) permissionStatus.onchange = null;
    };
  }, []);

  return status;
}

export interface StepStatus {
  support: StepSupport | null;
  /** The store app's pedometer (null: none, the motion estimate is used). */
  pedometer: PedometerStatus | null;
}

/**
 * How the steps will be counted, read without prompting. The store app's pedometer is read again when the page comes
 * back (from the phone's settings, where the permission may have been allowed).
 */
export function useStepSupport(): StepStatus | "checking" {
  const [status, setStatus] = useState<StepStatus | "checking">("checking");
  useEffect(() => {
    const provider = getStepProvider();
    if (!provider?.pedometer) {
      setStatus({ support: provider?.support() ?? null, pedometer: null });
      return;
    }
    let cancelled = false;
    const read = () =>
      (provider.pedometer?.() ?? Promise.resolve(null))
        .catch(() => null)
        .then((pedometer) => {
          if (!cancelled) setStatus({ support: provider.support(), pedometer });
        });
    void read();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void read();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  return status;
}

interface StatusPanelProps {
  mode: RunMode;
  countSteps: boolean;
  location: LocationStatus;
  stepSupport: StepStatus | "checking";
  storage: LocalStorageStatus;
  weight: { status: WeightStatus; weightKg: number | null };
}

/** What will be measured, before the start: GPS, steps, local save and the weight used for the calories. */
export function StatusPanel({ mode, countSteps, location, stepSupport, storage, weight }: StatusPanelProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const platform = useNativePlatform();

  let gps: { tone: Tone; value: string; detail: ReactNode };
  if (mode === "treadmill") gps = { tone: "muted", value: t("running.status.gps_not_used"), detail: null };
  else if (!location.support.supported) {
    gps = {
      tone: "error",
      value: t("running.status.gps_unsupported"),
      detail: location.support.reason === "insecure" ? t("running.status.gps_insecure") : t("running.status.gps_no_api"),
    };
  } else if (location.permission === "granted") gps = { tone: "ok", value: t("running.status.gps_granted"), detail: null };
  else if (location.permission === "denied") gps = { tone: "error", value: t("running.status.gps_denied"), detail: t(locationDeniedHelpKey(platform)) };
  else if (location.permission === "checking") gps = { tone: "muted", value: t("running.status.checking"), detail: null };
  else gps = { tone: "info", value: t("running.status.gps_prompt"), detail: t(runningTextKey("running.permissions.location_explain", platform)) };

  let steps: { tone: Tone; value: string; detail: ReactNode };
  const stepsWith = stepSupport === "checking" ? null : stepSupport.support;
  const pedometer = stepSupport === "checking" ? null : stepSupport.pedometer;
  if (!countSteps) steps = { tone: "muted", value: t("running.status.steps_off"), detail: null };
  else if (stepSupport === "checking") steps = { tone: "muted", value: t("running.status.checking"), detail: null };
  // Store app with a step sensor: its pedometer, asked at the next step; refused, the motion estimate (screen on only)
  else if (pedometer?.permission === "granted") steps = { tone: "ok", value: t("running.pedometer.name"), detail: t("running.pedometer.ready_hint") };
  else if (pedometer?.permission === "prompt") steps = { tone: "info", value: t("running.pedometer.permission"), detail: t("running.pedometer.explain") };
  else if (pedometer) {
    const help = platform === "ios" ? "running.pedometer.denied_help_ios" : "running.pedometer.denied_help_android";
    steps = { tone: "warn", value: t("running.pedometer.denied"), detail: t(help) };
  } else if (!stepsWith || !stepsWith.supported) steps = { tone: "muted", value: t("running.status.steps_unsupported"), detail: t("running.status.steps_unsupported_hint") };
  // The app's web view grants the motion sensors without asking (Capacitor): no Safari prompt to explain there
  else if (stepsWith.needsPermission && !platform) steps = { tone: "info", value: t("running.status.steps_permission"), detail: t("running.permissions.motion_explain") };
  else steps = { tone: "ok", value: t("running.status.steps_available"), detail: t("running.status.steps_available_hint") };

  const save: { tone: Tone; value: string; detail: ReactNode } =
    storage === "ok"
      ? { tone: "ok", value: t("running.status.storage_ok"), detail: t("running.status.storage_ok_hint") }
      : storage === "checking"
        ? { tone: "muted", value: t("running.status.checking"), detail: null }
        : storage === "unavailable"
          ? { tone: "error", value: t("running.status.storage_unavailable"), detail: t("running.status.storage_unavailable_hint") }
          : { tone: "warn", value: t("running.status.storage_error"), detail: t("running.status.storage_error_hint") };

  let calories: { tone: Tone; value: string; detail: ReactNode; action?: StatusRowProps["action"] };
  if ((weight.status === "ready" || weight.status === "cached") && weight.weightKg !== null) {
    calories = {
      tone: "ok",
      value: t("running.status.weight_value", { weight: formatNumber(weight.weightKg, locale, 1) }),
      detail: weight.status === "cached" ? t("running.status.weight_cached") : t("running.status.weight_hint"),
    };
  } else if (weight.status === "loading") calories = { tone: "muted", value: t("running.status.checking"), detail: null };
  else if (weight.status === "guest") {
    calories = {
      tone: "warn",
      value: t("running.status.no_weight"),
      detail: t("running.status.weight_guest"),
      action: { href: `/${locale}/auth/signin`, label: t("running.status.sign_in") },
    };
  } else {
    calories = {
      tone: "warn",
      value: weight.status === "error" ? t("running.status.weight_error") : t("running.status.no_weight"),
      detail: t("running.status.weight_missing"),
      action: { href: `/${locale}/onboarding`, label: t("running.status.edit_profile") },
    };
  }

  return (
    <section className={sectionClass}>
      <h2 className={legendClass}>{t("running.status.title")}</h2>
      <ul className="divide-y divide-slate-100 dark:divide-slate-700/60">
        <StatusRow icon={MapPin} label={t("running.status.gps")} tone={gps.tone} value={gps.value}>
          {gps.detail}
        </StatusRow>
        <StatusRow icon={Footprints} label={t("running.status.steps")} tone={steps.tone} value={steps.value}>
          {steps.detail}
        </StatusRow>
        <StatusRow icon={Database} label={t("running.status.storage")} tone={save.tone} value={save.value}>
          {save.detail}
        </StatusRow>
        <StatusRow action={calories.action} icon={Flame} label={t("running.status.calories")} tone={calories.tone} value={calories.value}>
          {calories.detail}
        </StatusRow>
      </ul>
    </section>
  );
}
