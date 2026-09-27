import webpush from "web-push";

import { buildPushPayload, isGoneStatus, type PushPayload, type PushSubscriptionInput } from "../model/push-payload";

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

export async function countSubscriptions(userId: string) {
  return prisma.pushSubscription.count({ where: { userId } });
}

/**
 * Sends one notification to every device of these members. Never throws: a notification is a bonus on top of the bell
 * and the e-mail. Devices the push service no longer knows are forgotten. Returns how many were delivered.
 */
export async function sendPushToUsers(userIds: string[], payload: PushPayload): Promise<number> {
  if (userIds.length === 0 || !configure()) return 0;
  const subscriptions = await prisma.pushSubscription.findMany({ where: { userId: { in: [...new Set(userIds)] } } });
  const body = JSON.stringify(buildPushPayload(payload));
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
