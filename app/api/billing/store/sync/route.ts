import { NextRequest, NextResponse } from "next/server";

import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { storeBillingConfigured } from "@/features/billing/server/store.server";
import { getAccess } from "@/features/billing/server/access.server";
import { creditBalance } from "@/features/ai-credits/server/credits.server";
import { syncStorePurchases } from "@/features/ai-credits/server/credits-store.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/billing/store/sync — the app calls it right after a purchase or a restore in the store: the member's store
 * subscriptions and AI credit packs are read from RevenueCat at once (the webhook may come a few seconds later).
 * 200 { premium, tier, credits } (credits: the balance after it), 401 not signed in, 503 RevenueCat not set up, 502
 * RevenueCat unreachable.
 */
export async function POST(request: NextRequest) {
  const session = await getMobileCompatibleSession(request);
  if (!session?.user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!storeBillingConfigured()) return NextResponse.json({ error: "STORE_BILLING_OFF" }, { status: 503 });
  try {
    await syncStorePurchases(session.user.id);
  } catch (error) {
    console.error("[billing] store sync", error);
    return NextResponse.json({ error: "SYNC_FAILED" }, { status: 502 });
  }
  const [access, credits] = await Promise.all([getAccess(session.user.id), creditBalance(session.user.id)]);
  return NextResponse.json({ premium: access.premium, tier: access.tier, credits }, { headers: { "Cache-Control": "no-store" } });
}
