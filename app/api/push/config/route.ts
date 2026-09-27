import { NextResponse } from "next/server";

import { vapidPublicKey } from "@/features/push/server/push.server";

/** The public half of the VAPID key pair, for the browser's subscription (null: notifications not set up). */
export function GET() {
  return NextResponse.json({ publicKey: vapidPublicKey() }, { headers: { "Cache-Control": "public, max-age=3600" } });
}
