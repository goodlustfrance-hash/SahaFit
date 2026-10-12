import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { locales } from "locales/types";

import { prisma } from "@/shared/lib/prisma";
import { storeAppFromUserAgent, storeBillingPlatformFromUserAgent } from "@/shared/lib/native/store-app";
import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { getStripe } from "@/features/billing/server/stripe.server";
import { createPortalUrl } from "@/features/billing/server/billing.server";

export const runtime = "nodejs";

const bodySchema = z.object({ locale: z.enum(locales).default("fr") });

/**
 * POST /api/billing/portal — { locale } → { url }: the Stripe customer portal (change plan or card, invoices, cancel in
 * a few clicks; from the Android app, its way back opens the app again). 401 not signed in, 403 asked from the iPhone
 * app (its plan changes would be bought outside the App Store), 404 never subscribed, 503 payments not set up.
 */
export async function POST(req: NextRequest) {
  const userAgent = req.headers.get("user-agent");
  if (storeBillingPlatformFromUserAgent(userAgent)) return NextResponse.json({ error: "STORE_APP" }, { status: 403 });
  const session = await getMobileCompatibleSession(req);
  if (!session?.user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: "PAYMENTS_OFF" }, { status: 503 });
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { stripeCustomerId: true } });
  if (!user?.stripeCustomerId) return NextResponse.json({ error: "NO_SUBSCRIPTION" }, { status: 404 });
  try {
    const returnToApp = storeAppFromUserAgent(userAgent) === "android";
    return NextResponse.json({ url: await createPortalUrl(stripe, session.user.id, parsed.data.locale, { returnToApp }) });
  } catch (error) {
    console.error("[billing] portal failed", error);
    return NextResponse.json({ error: "PORTAL_FAILED" }, { status: 502 });
  }
}
