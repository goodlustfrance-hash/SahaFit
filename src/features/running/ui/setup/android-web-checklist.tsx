"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BatteryWarning, Bell, BellOff, BellRing, Check, ChevronRight, Download, Headphones, Lightbulb, Moon, SunDim } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { readNotificationPermission, requestNotificationPermission } from "./notification-permission";
import { readChecklistAcknowledged, writeChecklistAcknowledged } from "./android-checklist";
import { WebNotice } from "../web-notice";
import { secondaryButtonClass } from "../styles";

import type { LucideIcon } from "lucide-react";
import type { NotificationPermissionState } from "./notification-permission";

import { cn } from "@/shared/lib/utils";
import { paths } from "@/shared/constants/paths";

const ITEMS: ReadonlyArray<{ key: "screen" | "music" | "battery" | "brightness"; icon: LucideIcon }> = [
  { key: "screen", icon: Moon },
  { key: "music", icon: Headphones },
  { key: "battery", icon: BatteryWarning },
  { key: "brightness", icon: SunDim },
];

/**
 * "Me prévenir si le suivi s'arrête": the notification permission the alert of an interrupted run needs, asked in the
 * tap (notification-permission.ts), never a push subscription. Hidden without the Notification API; once answered, a
 * short state instead of the button.
 */
function InterruptionAlertPermission() {
  const t = useI18n();
  const [state, setState] = useState<NotificationPermissionState | null>(null);
  const [asking, setAsking] = useState(false);

  // Read after the mount: the server render knows nothing of this browser
  useEffect(() => {
    setState(readNotificationPermission());
  }, []);

  if (state === null || state === "unsupported") return null;

  if (state === "default") {
    const ask = () => {
      setAsking(true);
      // Synchronously in the tap: Chrome only shows its prompt for a user gesture
      void requestNotificationPermission()
        .then(setState)
        .finally(() => setAsking(false));
    };
    return (
      <button
        className={cn(secondaryButtonClass, "mt-4 w-full border-amber-500/40 py-2 text-center text-amber-100 hover:border-amber-400 dark:border-amber-500/40 dark:text-amber-100")}
        disabled={asking}
        onClick={ask}
        type="button"
      >
        <BellRing aria-hidden className="h-5 w-5 flex-none" />
        {t("running.android_web.notify")}
      </button>
    );
  }

  const granted = state === "granted";
  const Icon = granted ? Bell : BellOff;
  return (
    <p className={cn("mt-4 flex gap-2 text-sm leading-relaxed", granted ? "text-emerald-300" : "text-white/75")} role="status">
      <Icon aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
      <span className="min-w-0">{granted ? t("running.android_web.notify_granted") : t("running.android_web.notify_denied")}</span>
    </p>
  );
}

/**
 * Before "Préparer le GPS" on the website in an Android browser (android-web.ts): what keeps a run tracked in Chrome,
 * whose GPS stops with the screen, and the SahaFit app for Android for a GPS that goes on with the screen off.
 * Acknowledged once on this device ("J'ai compris"), it folds into the Android web notice and a link that opens it
 * again. Never shown in the store apps.
 */
export function AndroidWebChecklist() {
  const t = useI18n();
  const locale = useCurrentLocale();
  // Read after the mount: the server render knows nothing of this device
  const [open, setOpen] = useState<boolean | null>(null);

  useEffect(() => {
    setOpen(!readChecklistAcknowledged());
  }, []);

  if (open === null) return null;

  if (!open) {
    return (
      <div className="space-y-2">
        <WebNotice compact />
        <button
          className="mx-auto flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-amber-800 underline-offset-4 hover:underline dark:text-amber-300"
          onClick={() => setOpen(true)}
          type="button"
        >
          <Lightbulb aria-hidden className="h-4 w-4" />
          {t("running.android_web.reopen")}
        </button>
      </div>
    );
  }

  const acknowledge = () => {
    writeChecklistAcknowledged();
    setOpen(false);
  };

  return (
    <section
      aria-labelledby="android-web-checklist-title"
      className="relative overflow-hidden rounded-3xl border border-amber-400/60 bg-gradient-to-b from-slate-900 to-black p-5 text-white shadow-xl"
    >
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#b45309] via-[#f59e0b] to-[#fbbf24]" />
      <h2 className="text-lg font-black leading-tight text-amber-300" id="android-web-checklist-title">
        {t("running.android_web.title")}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-white/75">{t("running.android_web.intro")}</p>

      <ul className="mt-4 space-y-3">
        {ITEMS.map(({ key, icon: Icon }) => (
          <li className="flex gap-3" key={key}>
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-amber-500/15 text-amber-300">
              <Icon aria-hidden className="h-5 w-5" />
            </span>
            <span className="min-w-0 pt-1.5 text-sm leading-relaxed text-white/90">{t(`running.android_web.${key}`)}</span>
          </li>
        ))}
      </ul>

      <InterruptionAlertPermission />

      <div className="mt-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
        <p className="text-sm font-semibold leading-relaxed text-amber-100">{t("running.android_web.app")}</p>
        <Link
          className={cn(
            "mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-4 font-bold text-amber-950 !no-underline shadow-md transition active:scale-[0.99]",
          )}
          href={`/${locale}${paths.androidApp}`}
        >
          <Download aria-hidden className="h-5 w-5" />
          {t("running.android_web.app_link")}
          <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
        </Link>
      </div>

      <button className={cn(secondaryButtonClass, "mt-4 w-full border-white/25 text-white hover:border-amber-400 dark:border-white/25")} onClick={acknowledge} type="button">
        <Check aria-hidden className="h-5 w-5" />
        {t("running.android_web.ack")}
      </button>
    </section>
  );
}
