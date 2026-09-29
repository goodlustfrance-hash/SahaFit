import { NextResponse } from "next/server";

import { isNativePushConfigured, vapidPublicKey } from "@/features/push/server/push.server";

/**
 * The public half of the VAPID key pair, for the browser's subscription (null: notifications not set up), and whether
 * the store app's notifications (Firebase Cloud Messaging) can be sent.
 */
export function GET() {
  return NextResponse.json(
    { publicKey: vapidPublicKey(), native: isNativePushConfigured() },
    { headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
