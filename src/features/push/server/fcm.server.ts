import { createSign } from "node:crypto";

import type { PushPayload } from "../model/push-payload";

import { env } from "@/env";

/**
 * Notifications of the store app, through Firebase Cloud Messaging (HTTP v1 API): Android directly, iOS through the
 * APNs key uploaded to Firebase. Authenticated with a Firebase service account (FIREBASE_SERVICE_ACCOUNT, its JSON key
 * as is or base64); without it only the website's Web Push is sent.
 */

export interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

export function fcmServiceAccount(raw: string | undefined = env.FIREBASE_SERVICE_ACCOUNT): ServiceAccount | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const parsed = JSON.parse(value.startsWith("{") ? value : Buffer.from(value, "base64").toString("utf8")) as Partial<ServiceAccount>;
    if (parsed.project_id && parsed.client_email && parsed.private_key) {
      return { project_id: parsed.project_id, client_email: parsed.client_email, private_key: parsed.private_key };
    }
  } catch {
    // A malformed key is treated as no key: the website's notifications still go
  }
  return null;
}

const base64url = (text: string) => Buffer.from(text).toString("base64url");

let cachedToken: { email: string; value: string; expiresAt: number } | null = null;

/** A Google OAuth token for FCM, signed with the service account's key (JWT bearer grant), kept until shortly before it expires. */
async function accessToken(account: ServiceAccount): Promise<string> {
  if (cachedToken && cachedToken.email === account.client_email && cachedToken.expiresAt - 60_000 > Date.now()) return cachedToken.value;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64url(
    JSON.stringify({
      iss: account.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  )}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(account.private_key).toString("base64url");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
  });
  if (!response.ok) throw new Error(`Google OAuth answered ${response.status}`);
  const body = (await response.json()) as { access_token: string; expires_in: number };
  cachedToken = { email: account.client_email, value: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
  return body.access_token;
}

/** The FCM message: a visible notification, the page to open on tap, the app's "alerts" channel and icon on Android. */
export function fcmMessage(token: string, payload: PushPayload) {
  return {
    message: {
      token,
      notification: { title: payload.title, body: payload.body },
      data: { url: payload.url, ...(payload.tag ? { tag: payload.tag } : {}) },
      android: {
        priority: "high",
        ttl: "86400s",
        notification: { channel_id: "alerts", icon: "ic_stat_sahafit", color: "#F59E0B", ...(payload.tag ? { tag: payload.tag } : {}) },
      },
      apns: {
        headers: { "apns-priority": "10", ...(payload.tag ? { "apns-collapse-id": payload.tag } : {}) },
        payload: { aps: { sound: "default" } },
      },
    },
  };
}

export type FcmResult = "sent" | "gone" | "failed";

/** Sends one notification to one phone. "gone": the token is no longer valid (app removed, token replaced). */
export async function sendFcm(account: ServiceAccount, token: string, payload: PushPayload): Promise<FcmResult> {
  const response = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.project_id)}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken(account)}`, "Content-Type": "application/json" },
    body: JSON.stringify(fcmMessage(token, payload)),
  });
  if (response.ok) return "sent";
  const text = await response.text().catch(() => "");
  // UNREGISTERED comes as 404; a token FCM cannot read comes as 400 naming the registration token
  if (response.status === 404 || /UNREGISTERED|registration token/i.test(text)) return "gone";
  console.error(`[push] FCM answered ${response.status}`, text.slice(0, 300));
  return "failed";
}
