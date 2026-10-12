import { NextRequest, NextResponse } from "next/server";

import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { creditBalance } from "@/features/ai-credits/server/credits.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/billing/credits — the signed-in member's AI credit balance. The Android app reads it for a few seconds after
 * a credits checkout in its browser tab, until the Stripe webhook has added the pack. 200 { credits }, 401 not signed in.
 */
export async function GET(req: NextRequest) {
  const session = await getMobileCompatibleSession(req);
  if (!session?.user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json({ credits: await creditBalance(session.user.id) }, { headers: { "Cache-Control": "no-store" } });
}
