import type { Prisma } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";
import { isNativePushConfigured, isPushConfigured } from "@/features/push/server/push.server";
import { env } from "@/env";

/**
 * Who an announcement reaches, for Admin → Annonces before publishing: the members who see it in the bell, the ones a
 * push notification can reach, and the ones the e-mail goes to. The filters are those of deliverAnnouncement
 * (deliver-announcement.server.ts), so the numbers shown are the ones the sending will use.
 */

export interface AnnouncementAudience {
  /** Accounts that see it in the bell: every account that is not banned */
  members: number;
  /** Members with at least one device that takes notifications (a browser, or the Android app) */
  pushMembers: number;
  /** Their devices: browsers (Web Push) and phones of the store app (FCM; the iOS 1.0 app has no push) */
  pushDevices: { web: number; app: number };
  /** Opted in to "Recevoir les nouveautés par e-mail" with a confirmed address: who the e-mail goes to */
  emailMembers: number;
  /** Opted in but the address is not confirmed yet: the e-mail skips them */
  emailUnverified: number;
  /** What can leave at all: without the keys or the e-mail server, nothing is sent (the sending waits for the server) */
  configured: { webPush: boolean; appPush: boolean; email: boolean };
}

/** Not banned, or the ban is over: the same rule as the sending */
const notBanned = (now: Date): Prisma.UserWhereInput => ({ OR: [{ banned: null }, { banned: false }, { banExpires: { lt: now } }] });

export async function announcementAudience(now = new Date()): Promise<AnnouncementAudience> {
  const active = notBanned(now);
  const [members, pushMembers, web, app, emailMembers, emailUnverified] = await Promise.all([
    prisma.user.count({ where: active }),
    prisma.user.count({ where: { AND: [active, { OR: [{ pushSubscriptions: { some: {} } }, { nativePushTokens: { some: {} } }] }] } }),
    prisma.pushSubscription.count({ where: { user: active } }),
    prisma.nativePushToken.count({ where: { user: active } }),
    prisma.user.count({ where: { AND: [active, { newsEmailOptIn: true, emailVerified: true }] } }),
    prisma.user.count({ where: { AND: [active, { newsEmailOptIn: true, emailVerified: false }] } }),
  ]);
  return {
    members,
    pushMembers,
    pushDevices: { web, app },
    emailMembers,
    emailUnverified,
    configured: { webPush: isPushConfigured(), appPush: isNativePushConfigured(), email: Boolean(env.SMTP_HOST) },
  };
}
