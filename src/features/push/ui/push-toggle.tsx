"use client";

import { useCallback, useEffect, useState } from "react";
import { BellOff, BellRing, Check, Send } from "lucide-react";
import { useI18n } from "locales/client";

import { base64UrlToBytes } from "../model/push-payload";
import { disableNativePush, enableNativePush, nativePushState } from "./native-push";

import { cn } from "@/shared/lib/utils";
import { hasNativePush, isNativeApp } from "@/shared/lib/native/native-app";

/** "hidden": the store app without native push (the iOS 1.0 app): no card at all, never a "not available yet". */
type PushState = "checking" | "hidden" | "unsupported" | "ios_install" | "not_configured" | "denied" | "off" | "on";

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

async function pushConfig(): Promise<{ publicKey: string | null; native: boolean } | null> {
  const response = await fetch("/api/push/config");
  if (!response.ok) return null;
  return (await response.json()) as { publicKey: string | null; native: boolean };
}

const publicKey = async () => (await pushConfig())?.publicKey ?? null;

async function registration(): Promise<ServiceWorkerRegistration> {
  // The worker is registered by the layout; register it here too if this page came first
  return (await navigator.serviceWorker.getRegistration()) ?? navigator.serviceWorker.register("/sw.js");
}

const saveOnServer = (subscription: PushSubscription) =>
  fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(subscription.toJSON()) });

/**
 * Notifications of this device (Web Push): turn on, send a test, turn off. On iPhone they only exist in the app added
 * to the Home Screen (iOS 16.4+), which the card explains instead of a button that cannot work. In the store app they
 * are the phone's own notifications (Firebase Cloud Messaging, native-push.ts); a store app built without them shows
 * nothing, as an unfinished feature would be (App Store guideline 2.1).
 */
export function PushToggle({ className }: { className?: string }) {
  const t = useI18n();
  const [state, setState] = useState<PushState>("checking");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const check = useCallback(async () => {
    if (isNativeApp()) {
      if (!hasNativePush() || !(await pushConfig().catch(() => null))?.native) return setState("hidden");
      setState(await nativePushState());
      return;
    }
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setState(isIos() ? "ios_install" : "unsupported");
      return;
    }
    if (!(await publicKey().catch(() => null))) return setState("not_configured");
    if (Notification.permission === "denied") return setState("denied");
    const subscription = await (await registration()).pushManager.getSubscription().catch(() => null);
    if (subscription) {
      // Keeps the server in step (a new account on this phone, a database restored…)
      void saveOnServer(subscription).catch(() => undefined);
      setState("on");
    } else {
      setState("off");
    }
  }, []);

  useEffect(() => {
    // "This browser cannot receive notifications" is a website text: the store app shows nothing instead
    void check().catch(() => setState(isNativeApp() ? "hidden" : "unsupported"));
  }, [check]);

  const enable = async () => {
    setBusy(true);
    setMessage(null);
    try {
      if (isNativeApp()) {
        setState(await enableNativePush(t("coach_alerts.push_title")));
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const key = await publicKey();
      if (!key) return setState("not_configured");
      const worker = await registration();
      const subscription =
        (await worker.pushManager.getSubscription()) ??
        (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(key) }));
      const response = await saveOnServer(subscription);
      if (!response.ok) throw new Error(`subscribe ${response.status}`);
      setState("on");
    } catch {
      setMessage(t("coach_alerts.push_error"));
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setMessage(null);
    try {
      if (isNativeApp()) {
        await disableNativePush();
        setState("off");
        return;
      }
      const subscription = await (await registration()).pushManager.getSubscription();
      if (subscription) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        }).catch(() => undefined);
        await subscription.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/push/test", { method: "POST" });
      const { delivered } = (await response.json()) as { delivered?: number };
      setMessage(delivered ? t("coach_alerts.push_test_sent") : t("coach_alerts.push_test_none"));
    } catch {
      setMessage(t("coach_alerts.push_error"));
    } finally {
      setBusy(false);
    }
  };

  if (state === "checking" || state === "hidden") return null;

  const note =
    state === "unsupported"
      ? t("coach_alerts.push_unsupported")
      : state === "ios_install"
        ? t("coach_alerts.push_ios_hint")
        : state === "not_configured"
          ? t("coach_alerts.push_not_configured")
          : state === "denied"
            ? t("coach_alerts.push_denied")
            : null;

  return (
    <div className={cn("rounded-2xl border border-amber-300/60 bg-amber-50 p-3 dark:border-amber-700/40 dark:bg-amber-900/10", className)}>
      <p className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
        {state === "on" ? <BellRing aria-hidden className="h-4 w-4 text-amber-500" /> : <BellOff aria-hidden className="h-4 w-4 text-slate-400" />}
        {t("coach_alerts.push_title")}
      </p>
      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{note ?? t("coach_alerts.push_hint")}</p>
      {(state === "off" || state === "on") && (
        <div className="mt-2 flex flex-wrap gap-2">
          {state === "off" ? (
            <button className="btn btn-sm btn-warning min-h-10 gap-1.5" disabled={busy} onClick={enable} type="button">
              <BellRing aria-hidden className="h-4 w-4" />
              {t("coach_alerts.push_enable")}
            </button>
          ) : (
            <>
              <span className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                <Check aria-hidden className="h-4 w-4" />
                {t("coach_alerts.push_on")}
              </span>
              <button className="btn btn-sm btn-outline min-h-10 gap-1.5" disabled={busy} onClick={test} type="button">
                <Send aria-hidden className="h-4 w-4" />
                {t("coach_alerts.push_test")}
              </button>
              <button className="btn btn-sm btn-ghost min-h-10" disabled={busy} onClick={disable} type="button">
                {t("coach_alerts.push_disable")}
              </button>
            </>
          )}
        </div>
      )}
      {message && (
        <p aria-live="polite" className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
          {message}
        </p>
      )}
    </div>
  );
}
