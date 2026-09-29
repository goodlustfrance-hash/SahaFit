"use client";

import { hasNativePush, nativePlatform } from "@/shared/lib/native/native-app";

/**
 * Notifications of the store app (@capacitor/push-notifications, Firebase Cloud Messaging). The phone's token is sent to
 * the server (/api/push/native), which sends through FCM next to the website's Web Push. Only called when the app build
 * has its Firebase config (hasNativePush): without it the plugin would stop the app.
 */

type PushModule = typeof import("@capacitor/push-notifications");
let pushModule: Promise<PushModule> | null = null;
const plugin = async () => (await (pushModule ??= import("@capacitor/push-notifications"))).PushNotifications;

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

export type NativePushState = "off" | "on" | "denied";

export async function nativePushState(): Promise<NativePushState> {
  const { receive } = await (await plugin()).checkPermissions();
  if (receive === "denied") return "denied";
  return receive === "granted" && savedToken() ? "on" : "off";
}

/** The phone's token from FCM (register() answers through listeners). */
async function fcmToken(): Promise<string> {
  const push = await plugin();
  return new Promise<string>((resolve, reject) => {
    const handles: Array<Promise<{ remove: () => Promise<void> }>> = [];
    const done = (finish: () => void) => {
      clearTimeout(timer);
      for (const handle of handles) void handle.then((listener) => listener.remove()).catch(() => undefined);
      finish();
    };
    const timer = setTimeout(() => done(() => reject(new Error("registration timeout"))), 20_000);
    handles.push(push.addListener("registration", (token) => done(() => resolve(token.value))));
    handles.push(push.addListener("registrationError", (error) => done(() => reject(new Error(error.error)))));
    push.register().catch((error: unknown) => done(() => reject(error)));
  });
}

async function sendToken(token: string): Promise<boolean> {
  const platform = nativePlatform();
  if (!platform) return false;
  const response = await fetch("/api/push/native", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, platform }),
  }).catch(() => null);
  return Boolean(response?.ok);
}

/** Asks for the permission, creates the Android channel, registers the phone and sends its token. */
export async function enableNativePush(channelName: string): Promise<NativePushState> {
  const push = await plugin();
  const { receive } = await push.requestPermissions();
  if (receive !== "granted") return receive === "denied" ? "denied" : "off";
  if (nativePlatform() === "android") {
    const channel = { id: ALERTS_CHANNEL, name: channelName, importance: 4 as const, visibility: 1 as const, vibration: true };
    await push.createChannel(channel).catch(() => undefined);
  }
  const token = await fcmToken();
  if (!(await sendToken(token))) throw new Error("token not saved");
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
  await (await plugin()).unregister().catch(() => undefined);
}

/**
 * At each start of the app: the tapped notification opens its page, and a phone that accepted notifications sends its
 * token again (FCM may have replaced it; a new account may be signed in). Returns a cleanup.
 */
export async function startNativePush(signedIn: boolean): Promise<() => void> {
  if (!hasNativePush()) return () => undefined;
  const push = await plugin();
  const tapped = await push.addListener("pushNotificationActionPerformed", (action) => {
    const url = (action.notification.data as { url?: unknown } | undefined)?.url;
    if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//")) window.location.assign(url);
  });
  if (signedIn && savedToken()) {
    const { receive } = await push.checkPermissions();
    if (receive === "granted") {
      void fcmToken()
        .then(async (token) => {
          if (await sendToken(token)) localStorage.setItem(TOKEN_KEY, token);
        })
        .catch(() => undefined);
    }
  }
  return () => void tapped.remove();
}
