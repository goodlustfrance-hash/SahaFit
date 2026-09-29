import webpush from "web-push";

import { buildPushPayload, isGoneStatus, type PushPayload, type PushSubscriptionInput } from "../model/push-payload";
import { fcmServiceAccount, sendFcm } from "./fcm.server";

import { prisma } from "@/shared/lib/prisma";
import { SiteConfig } from "@/shared/config/site-config";
import { env } from "@/env";

/**
 * Web Push: notifications on the phones and computers where a member accepted them, even with the app closed. Signed
 * with the site's VAPID key pair (Vercel variables VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY); without it, nothing is sent
 * and the app says notifications are not available.
 */
export function vapidPublicKey(): string | null {
  return env.VAPID_PUBLIC_KEY?.trim() || null;
}

export function isPushConfigured(): boolean {
  return Boolean(vapidPublicKey() && env.VAPID_PRIVATE_KEY?.trim());
}

let configured = false;
function configure(): boolean {
  if (!isPushConfigured()) return false;
  if (!configured) {
    webpush.setVapidDetails(env.VAPID_SUBJECT?.trim() || `mailto:${SiteConfig.email.contact}`, vapidPublicKey()!, env.VAPID_PRIVATE_KEY!.trim());
    configured = true;
  }
  return true;
}

/** A device subscribed: stored once per endpoint (a phone shared by two accounts goes to the last one signed in). */
export async function saveSubscription(userId: string, subscription: PushSubscriptionInput, userAgent: string | null) {
  const data = { userId, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth, userAgent: userAgent?.slice(0, 300) ?? null, lastSeenAt: new Date() };
  await prisma.pushSubscription.upsert({ where: { endpoint: subscription.endpoint }, create: { endpoint: subscription.endpoint, ...data }, update: data });
}

export async function removeSubscription(userId: string, endpoint: string) {
  await prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
}

/** Devices of the member that receive notifications: browsers and phones of the store app. */
export async function countSubscriptions(userId: string) {
  const [web, native] = await Promise.all([
    prisma.pushSubscription.count({ where: { userId } }),
    prisma.nativePushToken.count({ where: { userId } }),
  ]);
  return web + native;
}

/** Native notifications of the store app (Firebase Cloud Messaging) can be sent: FIREBASE_SERVICE_ACCOUNT is set. */
export function isNativePushConfigured(): boolean {
  return fcmServiceAccount() !== null;
}

/** A phone of the store app accepted notifications: its FCM token, once (a phone shared by two accounts goes to the last one). */
export async function saveNativeToken(userId: string, token: string, platform: "android" | "ios") {
  const data = { userId, platform, lastSeenAt: new Date() };
  await prisma.nativePushToken.upsert({ where: { token }, create: { token, ...data }, update: data });
}

export async function removeNativeToken(userId: string, token: string) {
  await prisma.nativePushToken.deleteMany({ where: { userId, token } });
}

/**
 * Sends one notification to every device of these members: the browsers (Web Push) and the phones of the store app
 * (FCM). Never throws: a notification is a bonus on top of the bell and the e-mail. Devices the push services no
 * longer know are forgotten. Returns how many were delivered.
 */
export async function sendPushToUsers(userIds: string[], payload: PushPayload): Promise<number> {
  if (userIds.length === 0) return 0;
  const ids = [...new Set(userIds)];
  const message = buildPushPayload(payload);
  const [web, native] = await Promise.all([sendWebPush(ids, message), sendNativePush(ids, message)]);
  return web + native;
}

async function sendNativePush(userIds: string[], message: PushPayload): Promise<number> {
  const account = fcmServiceAccount();
  if (!account) return 0;
  try {
    const tokens = await prisma.nativePushToken.findMany({ where: { userId: { in: userIds } }, select: { id: true, token: true } });
    const results = await Promise.all(
      tokens.map(async ({ id, token }) => {
        const result = await sendFcm(account, token, message).catch(() => "failed" as const);
        if (result === "gone") await prisma.nativePushToken.deleteMany({ where: { id } }).catch(() => undefined);
        return result === "sent";
      }),
    );
    return results.filter(Boolean).length;
  } catch (error) {
    console.error("[push] native notifications not sent", (error as Error).message);
    return 0;
  }
}

async function sendWebPush(userIds: string[], message: PushPayload): Promise<number> {
  if (!configure()) return 0;
  const subscriptions = await prisma.pushSubscription.findMany({ where: { userId: { in: userIds } } });
  const body = JSON.stringify(message);
  const results = await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        await webpush.sendNotification(
          { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
          body,
          { TTL: 60 * 60 * 24, urgency: "high" },
        );
        return true;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (isGoneStatus(status)) await prisma.pushSubscription.deleteMany({ where: { id: subscription.id } }).catch(() => undefined);
        else console.error(`[push] not delivered (${status ?? "network"})`, (error as Error).message);
        return false;
      }
    }),
  );
  return results.filter(Boolean).length;
}
