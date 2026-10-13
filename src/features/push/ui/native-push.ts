"use client";

import type { NativePushState } from "../model/native-push-card";

import { hasNativePush, nativePlatform } from "@/shared/lib/native/native-app";

/**
 * Notifications of the store app (@capacitor/push-notifications, Firebase Cloud Messaging). The phone's token is sent to
 * the server (/api/push/native), which sends through FCM next to the website's Web Push. Only called when the app build
 * has its Firebase config (hasNativePush): without it the plugin would stop the app.
 */

type PushModule = typeof import("@capacitor/push-notifications");
let pushModule: Promise<PushModule> | null = null;

/**
 * The plugin's module, never the plugin: Capacitor's plugin proxy answers every property, "then" included, so a promise
 * resolved with PushNotifications calls PushNotifications.then(), which the phone does not implement, and never settles
 * (every function here hung on Android and iOS). Each call site reads PushNotifications from the module.
 */
function pushPlugin(): Promise<PushModule> {
  pushModule ??= import("@capacitor/push-notifications").catch((error: unknown) => {
    // A chunk that did not load (offline) is asked again by the next call: the card's "Try again" can work
    pushModule = null;
    throw error;
  });
  return pushModule;
}

const TOKEN_KEY = "sahafit:native-push-token";
/** Android channel of the notifications sent by the server (fcm.server.ts channel_id). */
export const ALERTS_CHANNEL = "alerts";

const savedToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export type { NativePushState };

export async function nativePushState(): Promise<NativePushState> {
  const { PushNotifications } = await pushPlugin();
  const { receive } = await PushNotifications.checkPermissions();
  if (receive === "denied") return "denied";
  return receive === "granted" && savedToken() ? "on" : "off";
}

/** The phone's token from FCM (register() answers through listeners). */
async function fcmToken(): Promise<string> {
  const { PushNotifications } = await pushPlugin();
  return new Promise<string>((resolve, reject) => {
    const handles: Array<Promise<{ remove: () => Promise<void> }>> = [];
    const done = (finish: () => void) => {
      clearTimeout(timer);
      for (const handle of handles) void handle.then((listener) => listener.remove()).catch(() => undefined);
      finish();
    };
    const timer = setTimeout(() => done(() => reject(new Error("registration timeout"))), 20_000);
    handles.push(PushNotifications.addListener("registration", (token) => done(() => resolve(token.value))));
    handles.push(PushNotifications.addListener("registrationError", (error) => done(() => reject(new Error(`registration: ${error.error}`)))));
    PushNotifications.register().catch((error: unknown) => done(() => reject(error)));
  });
}

/** The error says what failed (network, HTTP status): the Android card shows it as its code. */
async function sendToken(token: string): Promise<void> {
  const platform = nativePlatform();
  if (!platform) throw new Error("token not saved: no platform");
  const response = await fetch("/api/push/native", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, platform }),
  }).catch(() => null);
  if (!response) throw new Error("token not saved: network");
  if (!response.ok) throw new Error(`token not saved: HTTP ${response.status}`);
}

/** Asks for the permission, creates the Android channel, registers the phone and sends its token. */
export async function enableNativePush(channelName: string): Promise<NativePushState> {
  const { PushNotifications } = await pushPlugin();
  const { receive } = await PushNotifications.requestPermissions();
  if (receive !== "granted") return receive === "denied" ? "denied" : "off";
  if (nativePlatform() === "android") {
    const channel = { id: ALERTS_CHANNEL, name: channelName, importance: 4 as const, visibility: 1 as const, vibration: true };
    await PushNotifications.createChannel(channel).catch(() => undefined);
  }
  const token = await fcmToken();
  await sendToken(token);
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // The server has it: only the "on" state of this card is lost
  }
  return "on";
}

export async function disableNativePush(): Promise<void> {
  const token = savedToken();
  if (token) {
    const init = { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) };
    await fetch("/api/push/native", init).catch(() => undefined);
  }
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Nothing kept
  }
  const { PushNotifications } = await pushPlugin();
  await PushNotifications.unregister().catch(() => undefined);
}

/**
 * At each start of the app: the tapped notification opens its page, and a phone that accepted notifications sends its
 * token again (FCM may have replaced it; a new account may be signed in). Returns a cleanup.
 */
export async function startNativePush(signedIn: boolean): Promise<() => void> {
  if (!hasNativePush()) return () => undefined;
  const { PushNotifications } = await pushPlugin();
  const tapped = await PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
    const url = (action.notification.data as { url?: unknown } | undefined)?.url;
    if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//")) window.location.assign(url);
  });
  if (signedIn && savedToken()) {
    const { receive } = await PushNotifications.checkPermissions();
    if (receive === "granted") {
      void fcmToken()
        .then(async (token) => {
          await sendToken(token);
          localStorage.setItem(TOKEN_KEY, token);
        })
        .catch(() => undefined);
    }
  }
  return () => void tapped.remove();
}
