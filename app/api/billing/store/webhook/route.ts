import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/shared/lib/prisma";
import { isStoreWebhookAuthorized, storeBillingConfigured } from "@/features/billing/server/store.server";
import { webhookUserIds } from "@/features/billing/model/store";
import { syncStorePurchases } from "@/features/ai-credits/server/credits-store.server";

export const runtime = "nodejs";

/**
 * POST /api/billing/store/webhook — RevenueCat's webhook (purchases, renewals, cancellations, refunds, transfers of the
 * store app, AI credit packs). The event only says whose purchases changed: they are read again from RevenueCat, the
 * source of truth. 401 without the shared secret, 503 when RevenueCat is not set up, 500 when RevenueCat cannot be read (it
 * retries later).
 */
export async function POST(request: NextRequest) {
  if (!storeBillingConfigured()) return NextResponse.json({ error: "STORE_BILLING_OFF" }, { status: 503 });
  if (!isStoreWebhookAuthorized(request.headers.get("authorization"))) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { event?: unknown } | null;
  const ids = webhookUserIds(body?.event);
  const members = ids.length > 0 ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true } }) : [];
  try {
    for (const member of members) await syncStorePurchases(member.id);
  } catch (error) {
    console.error("[billing] store webhook", error);
    return NextResponse.json({ error: "SYNC_FAILED" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, members: members.length });
}
