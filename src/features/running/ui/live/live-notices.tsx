"use client";

import { AlertTriangle, MapPinOff, Save, Sun, SunDim } from "lucide-react";
import { useI18n } from "locales/client";

import { locationDeniedHelpKey, runningTextKey } from "../app-texts";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { RunTrackerSnapshot } from "../../service/run-tracker";

import { cn } from "@/shared/lib/utils";
import { useNativePlatform } from "@/shared/lib/native/use-native-app";

function Notice({ icon: Icon, tone, title, children }: { icon: LucideIcon; tone: "error" | "warn" | "info"; title: string; children?: ReactNode }) {
  return (
    <div
      className={cn(
        "flex gap-3 rounded-2xl border p-3 text-sm",
        tone === "error" && "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-100",
        tone === "warn" && "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100",
        tone === "info" && "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200",
      )}
      role={tone === "info" ? undefined : "alert"}
    >
      <Icon aria-hidden className="mt-0.5 h-5 w-5 flex-none" />
      <div className="min-w-0">
        <p className="font-bold">{title}</p>
        {children && <div className="mt-0.5 leading-relaxed opacity-90">{children}</div>}
      </div>
    </div>
  );
}

/** Errors and states that matter for the data: GPS refused or lost, local save failing, screen kept on or not. */
export function LiveNotices({ snapshot }: { snapshot: RunTrackerSnapshot }) {
  const t = useI18n();
  const platform = useNativePlatform();
  const treadmill = snapshot.config?.mode === "treadmill";
  const notices: ReactNode[] = [];

  if (snapshot.error === "gps_denied") {
    notices.push(
      <Notice icon={MapPinOff} key="gps_denied" title={t("running.live.gps_denied_title")} tone="error">
        {t(locationDeniedHelpKey(platform))}
      </Notice>,
    );
  } else if (snapshot.error === "gps_unsupported") {
    notices.push(
      <Notice icon={MapPinOff} key="gps_unsupported" title={t("running.live.gps_unsupported_title")} tone="error">
        {t("running.status.gps_insecure")}
      </Notice>,
    );
  } else if (snapshot.error === "gps_unavailable") {
    notices.push(
      <Notice icon={MapPinOff} key="gps_unavailable" title={t("running.live.gps_unavailable_title")} tone="warn">
        {t("running.live.gps_unavailable_help")}
      </Notice>,
    );
  }

  if (snapshot.storage.state !== "ok") {
    notices.push(
      <Notice
        icon={Save}
        key="storage"
        title={snapshot.storage.state === "quota" ? t("running.live.storage_quota_title") : t("running.live.storage_error_title")}
        tone="error"
      >
        {t("running.live.storage_help", { count: snapshot.storage.pendingRecords })}
      </Notice>,
    );
  }

  const keepScreenOn = snapshot.config?.settings.keepScreenOn ?? false;
  if (keepScreenOn && snapshot.phase !== "finishing") {
    if (snapshot.wakeLock === "unsupported" || snapshot.wakeLock === "denied") {
      notices.push(
        <Notice icon={SunDim} key="wake" title={t("running.live.screen_not_kept")} tone="warn">
          {t(runningTextKey(snapshot.wakeLock === "denied" ? "running.live.screen_denied" : "running.live.screen_unsupported", platform))}
        </Notice>,
      );
    }
  }

  if (!treadmill && snapshot.phase === "recording" && snapshot.signal.signal === "weak") {
    notices.push(
      <Notice icon={AlertTriangle} key="weak" title={t("running.live.weak_title")} tone="info">
        {t("running.live.weak_help")}
      </Notice>,
    );
  }

  if (notices.length === 0) return null;
  return <div className="space-y-2">{notices}</div>;
}

/** Discreet line under the controls: is the screen kept on, and the reminder of the web limits. */
export function ScreenState({ snapshot }: { snapshot: RunTrackerSnapshot }) {
  const t = useI18n();
  const platform = useNativePlatform();
  const keepScreenOn = snapshot.config?.settings.keepScreenOn ?? false;
  const active = snapshot.wakeLock === "active";
  return (
    <p className="flex items-center justify-center gap-2 text-center text-xs text-slate-500 dark:text-slate-400">
      {active ? <Sun aria-hidden className="h-4 w-4 text-amber-500" /> : <SunDim aria-hidden className="h-4 w-4" />}
      {active ? t("running.live.screen_on") : keepScreenOn ? t(runningTextKey("running.live.screen_waiting", platform)) : t("running.live.screen_off")}
    </p>
  );
}
