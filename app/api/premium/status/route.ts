import { NextRequest, NextResponse } from "next/server";

import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { getAccess } from "@/features/billing/server/access.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/premium/status — { isPremium } of the signed-in member (kept for the mobile app; see /api/billing/access). */
export async function GET(req: NextRequest) {
  const session = await getMobileCompatibleSession(req);
  const access = await getAccess(session?.user?.id);
  return NextResponse.json({ isPremium: access.premium }, { headers: { "Cache-Control": "no-store" } });
}
