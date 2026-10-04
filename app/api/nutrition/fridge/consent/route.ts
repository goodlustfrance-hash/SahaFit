import { NextRequest, NextResponse } from "next/server";

import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { recordFridgeConsent } from "@/features/fridge/server/fridge-consent.server";

export const runtime = "nodejs";

/**
 * POST /api/nutrition/fridge/consent — the member accepted the Chef IA card: their photos, ingredients and choices may
 * be sent to the AI provider (Anthropic). 200 { ok }, 401 not signed in, 503 not recorded (database).
 */
export async function POST(req: NextRequest) {
  const session = await getMobileCompatibleSession(req);
  if (!session?.user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  try {
    await recordFridgeConsent(session.user.id);
  } catch (error) {
    console.error(`[fridge] consent not recorded: ${error instanceof Error ? error.message : String(error)}`);
    return NextResponse.json({ error: "CONSENT_UNAVAILABLE" }, { status: 503 });
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
