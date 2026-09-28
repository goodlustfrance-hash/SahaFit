import { NextRequest, NextResponse } from "next/server";

import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { stripeConfigured } from "@/features/billing/server/stripe.server";
import { getAccess } from "@/features/billing/server/access.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/billing/access — what the signed-in member may use (web and mobile app). Never cached: it changes with a
 * payment. 200 { signedIn, premium, tier, source, coachPlan, maxStudents, subscription, payments }.
 */
export async function GET(req: NextRequest) {
  const session = await getMobileCompatibleSession(req);
  const access = await getAccess(session?.user?.id);
  return NextResponse.json(
    {
      signedIn: Boolean(session?.user),
      premium: access.premium,
      tier: access.tier,
      source: access.source,
      coachPlan: access.coachPlan,
      maxStudents: access.maxStudents,
      subscription: access.subscription,
      payments: stripeConfigured(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
