import { NextRequest, NextResponse } from "next/server";

import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { storeBillingConfigured, syncStoreSubscriptions } from "@/features/billing/server/store.server";
import { getAccess } from "@/features/billing/server/access.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/billing/store/sync — the app calls it right after a purchase or a restore in the store: the member's store
 * subscriptions are read from RevenueCat at once (the webhook may come a few seconds later).
 * 200 { premium, tier }, 401 not signed in, 503 RevenueCat not set up, 502 RevenueCat unreachable.
 */
export async function POST(request: NextRequest) {
  const session = await getMobileCompatibleSession(request);
  if (!session?.user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!storeBillingConfigured()) return NextResponse.json({ error: "STORE_BILLING_OFF" }, { status: 503 });
  try {
    await syncStoreSubscriptions(session.user.id);
  } catch (error) {
    console.error("[billing] store sync", error);
    return NextResponse.json({ error: "SYNC_FAILED" }, { status: 502 });
  }
  const access = await getAccess(session.user.id);
  return NextResponse.json({ premium: access.premium, tier: access.tier }, { headers: { "Cache-Control": "no-store" } });
}
