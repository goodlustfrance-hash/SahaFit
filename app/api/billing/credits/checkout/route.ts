import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { locales } from "locales/types";

import { storeAppFromUserAgent, storeBillingPlatformFromUserAgent } from "@/shared/lib/native/store-app";
import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { getStripe } from "@/features/billing/server/stripe.server";
import { BillingError } from "@/features/billing/server/billing.server";
import { createCreditsCheckoutUrl } from "@/features/ai-credits/server/credits-stripe.server";
import { AI_CREDIT_PACK_IDS } from "@/features/ai-credits/model/credits";

export const runtime = "nodejs";

const bodySchema = z.object({
  pack: z.enum(AI_CREDIT_PACK_IDS),
  locale: z.enum(locales).default("fr"),
  // Terms of sale accepted and immediate access asked (the 14-day withdrawal period is waived): both required
  acceptTerms: z.literal(true),
  waiveWithdrawal: z.literal(true),
});

/**
 * POST /api/billing/credits/checkout — { pack, locale, acceptTerms: true, waiveWithdrawal: true } → { url }: the Stripe
 * Checkout page of an AI credits pack (from the Android app, it ends on the page that opens the app again). 400 invalid,
 * 401 not signed in, 403 asked from the iPhone app (it sells through the App Store only), 503 payments not set up.
 */
export async function POST(req: NextRequest) {
  const userAgent = req.headers.get("user-agent");
  if (storeBillingPlatformFromUserAgent(userAgent)) return NextResponse.json({ error: "STORE_APP" }, { status: 403 });
  const session = await getMobileCompatibleSession(req);
  if (!session?.user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: "PAYMENTS_OFF" }, { status: 503 });
  try {
    const url = await createCreditsCheckoutUrl(stripe, {
      userId: session.user.id,
      pack: parsed.data.pack,
      locale: parsed.data.locale,
      consentAt: new Date(),
      returnToApp: storeAppFromUserAgent(userAgent) === "android",
    });
    return NextResponse.json({ url });
  } catch (error) {
    if (error instanceof BillingError && error.code !== "user_missing") return NextResponse.json({ error: "PAYMENTS_OFF" }, { status: 503 });
    console.error("[billing] credits checkout failed", error);
    return NextResponse.json({ error: "CHECKOUT_FAILED" }, { status: 502 });
  }
}
