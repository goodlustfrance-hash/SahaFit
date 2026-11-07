"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { BellOff, BellRing, Check, RotateCw, Send } from "lucide-react";
import { useI18n } from "locales/client";

import { base64UrlToBytes } from "../model/push-payload";
import { ConnectionError, NATIVE_PUSH_CHECK_TIMEOUT_MS, nativePushCard, outcomeValue, shortErrorCode, within } from "../model/native-push-card";
import { disableNativePush, enableNativePush, nativePushState } from "./native-push";

import type { NativePushCard, NativePushFacts, NativePushProblem } from "../model/native-push-card";

import { cn } from "@/shared/lib/utils";
import { hasNativePush, isGalaxyStoreBuild, isNativeApp, nativePlatform } from "@/shared/lib/native/native-app";

/**
 * "hidden": the iPhone app without working native push (the iOS 1.0 app): no card at all, never a "not available yet".
 * "unavailable": the Android app whose notifications cannot work: the card says why (native-push-card.ts).
 */
type PushState = "checking" | "hidden" | "unavailable" | "unsupported" | "ios_install" | "not_configured" | "denied" | "off" | "on";

const UNAVAILABLE_TEXT = {
  app: "coach_alerts.push_unavailable_app",
  network: "coach_alerts.push_unavailable_network",
  server: "coach_alerts.push_unavailable_server",
  plugin: "coach_alerts.push_unavailable_phone",
  timeout: "coach_alerts.push_unavailable_phone",
} as const;

// Its own chunk, fetched only by an Android app built without push: the website never downloads the Android texts.
// Offline it may not load: the text above it still gives the address.
const AppUpdateAction = dynamic(
  () =>
    import("./app-update-action").then(
      (module) => module.AppUpdateAction,
      () => () => null,
    ),
  { ssr: false },
);

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

async function pushConfig(): Promise<{ publicKey: string | null; native: boolean } | null> {
  const response = await fetch("/api/push/config");
  if (!response.ok) return null;
  return (await response.json()) as { publicKey: string | null; native: boolean };
}

const publicKey = async () => (await pushConfig())?.publicKey ?? null;

/** The server's native flag, past the HTTP cache: max-age=3600 would keep an old {native: false} in the WebView for an hour. */
async function serverNative(signal: AbortSignal): Promise<boolean> {
  const response = await fetch("/api/push/config", { cache: "no-store", signal }).catch((error: unknown) => {
    // Never reached SahaFit: the card says to check the connection, not to wait for the server
    throw new ConnectionError(error);
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return ((await response.json()) as { native?: unknown }).native === true;
}

/**
 * The store app's card: the server then the plugin, each within 10 s; the plugin only in a build that has it. null:
 * the check was given up (the card closed), and the plugin is then not asked.
 */
async function nativeCard(signal: AbortSignal): Promise<NativePushCard | null> {
  const facts: NativePushFacts = { platform: nativePlatform(), appHasPush: hasNativePush(), galaxyStore: isGalaxyStoreBuild() };
  if (facts.appHasPush) facts.server = await within(serverNative(signal), NATIVE_PUSH_CHECK_TIMEOUT_MS, signal);
  if (signal.aborted) return null;
  if (outcomeValue(facts.server)) facts.permission = await within(nativePushState(), NATIVE_PUSH_CHECK_TIMEOUT_MS, signal);
  return signal.aborted ? null : nativePushCard(facts);
}

async function registration(): Promise<ServiceWorkerRegistration> {
  // The worker is registered by the layout; register it here too if this page came first
  return (await navigator.serviceWorker.getRegistration()) ?? navigator.serviceWorker.register("/sw.js");
}

const saveOnServer = (subscription: PushSubscription) =>
  fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(subscription.toJSON()) });

/**
 * Notifications of this device (Web Push): turn on, send a test, turn off. On iPhone they only exist in the app added
 * to the Home Screen (iOS 16.4+), which the card explains instead of a button that cannot work. In the store app they
 * are the phone's own notifications (Firebase Cloud Messaging, native-push.ts); an iPhone app without them shows
 * nothing, as an unfinished feature would be (App Store guideline 2.1), and the Android app says why, with a retry (or
 * saha-fit.com/android when the app itself must be updated, never in the Galaxy Store build: native-push-card.ts).
 */
export function PushToggle({ className }: { className?: string }) {
  const t = useI18n();
  const [state, setState] = useState<PushState>("checking");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<NativePushProblem | null>(null);
  /** code: the short technical line of an Android failure, for support. */
  const [message, setMessage] = useState<{ text: string; code: string | null } | null>(null);
  /** The mounted card's check (and its retries), given up when the card goes: the bell's dialog closes it. */
  const mounted = useRef<AbortController | null>(null);

  /** Sets nothing once `signal` is aborted: an answer that comes after the card closed is dropped. */
  const check = useCallback(async (signal: AbortSignal) => {
    const show = (next: PushState) => {
      if (!signal.aborted) setState(next);
    };
    if (isNativeApp()) {
      const card = await nativeCard(signal);
      if (!card || signal.aborted) return;
      setProblem(card.state === "unavailable" ? card : null);
      setState(card.state);
      return;
    }
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      show(isIos() ? "ios_install" : "unsupported");
      return;
    }
    if (!(await publicKey().catch(() => null))) return show("not_configured");
    if (Notification.permission === "denied") return show("denied");
    const subscription = await (await registration()).pushManager.getSubscription().catch(() => null);
    if (signal.aborted) return;
    if (subscription) {
      // Keeps the server in step (a new account on this phone, a database restored…)
      void saveOnServer(subscription).catch(() => undefined);
      setState("on");
    } else {
      setState("off");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    mounted.current = controller;
    // "This browser cannot receive notifications" is a website text: the store app shows nothing instead
    check(controller.signal).catch(() => {
      if (!controller.signal.aborted) setState(isNativeApp() ? "hidden" : "unsupported");
    });
    // No state set, no plugin asked and no timer left once the card is gone
    return () => controller.abort();
  }, [check]);

  const retry = async () => {
    const signal = mounted.current?.signal;
    if (!signal || signal.aborted) return;
    setBusy(true);
    setMessage(null);
    try {
      await check(signal);
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  };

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
    } catch (error) {
      // The Android app says which step failed, so that the member can report it
      setMessage({ text: t("coach_alerts.push_error"), code: nativePlatform() === "android" ? shortErrorCode(error) : null });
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
      setMessage({ text: delivered ? t("coach_alerts.push_test_sent") : t("coach_alerts.push_test_none"), code: null });
    } catch {
      setMessage({ text: t("coach_alerts.push_error"), code: null });
    } finally {
      setBusy(false);
    }
  };

  if (state === "checking" || state === "hidden") return null;

  const note =
    state === "unavailable" && problem
      ? t(UNAVAILABLE_TEXT[problem.reason])
      : state === "unsupported"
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
      {state === "unavailable" && problem && (
        <>
          {problem.code && <TechnicalCode code={problem.code} />}
          {problem.reason === "app" ? (
            // No retry: the build is read from its user agent, which stays the same until the app is updated
            <AppUpdateAction />
          ) : (
            <button className="btn btn-sm btn-outline mt-2 min-h-10 gap-1.5" disabled={busy} onClick={retry} type="button">
              <RotateCw aria-hidden className={cn("h-4 w-4", busy && "animate-spin")} />
              {t("coach_alerts.push_retry")}
            </button>
          )}
        </>
      )}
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
        <div aria-live="polite" className="mt-2">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{message.text}</p>
          {message.code && <TechnicalCode code={message.code} />}
        </div>
      )}
    </div>
  );
}

/**
 * The small grey line a screenshot carries to support ("Code : UNIMPLEMENTED…"). The code keeps its left-to-right order
 * in an Arabic line (<bdi dir="ltr">), and a long one wraps where it must instead of at every letter (break-all).
 */
function TechnicalCode({ code }: { code: string }) {
  const t = useI18n();
  return (
    <p className="mt-1 font-mono text-[11px] text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
      {t("coach_alerts.push_code", { code: <bdi dir="ltr">{code}</bdi> })}
    </p>
  );
}
