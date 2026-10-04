import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { locales } from "locales/types";

import { storeAppFromUserAgent } from "@/shared/lib/native/store-app";
import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { getStripe } from "@/features/billing/server/stripe.server";
import { BillingError, createCheckoutUrl } from "@/features/billing/server/billing.server";
import { PLAN_KEYS } from "@/features/billing/model/plans";

export const runtime = "nodejs";

const bodySchema = z.object({
  plan: z.enum(PLAN_KEYS),
  locale: z.enum(locales).default("fr"),
  // Terms of sale accepted and immediate access asked (the 14-day withdrawal period is waived): both required
  acceptTerms: z.literal(true),
  waiveWithdrawal: z.literal(true),
});

/**
 * POST /api/billing/checkout — { plan, locale, acceptTerms: true, waiveWithdrawal: true } → { url, kind }: the Stripe
 * Checkout page, or the customer portal ("portal") for a member who already has a subscription.
 * 400 invalid, 401 not signed in, 403 asked from the store app (it sells through the store only: App Store rule 3.1.1,
 * Google Play's billing policy), 409 a store subscription is in force (changed in the store app), 503 payments not set
 * up yet.
 */
export async function POST(req: NextRequest) {
  if (storeAppFromUserAgent(req.headers.get("user-agent"))) return NextResponse.json({ error: "STORE_APP" }, { status: 403 });
  const session = await getMobileCompatibleSession(req);
  if (!session?.user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: "PAYMENTS_OFF" }, { status: 503 });
  try {
    const result = await createCheckoutUrl(stripe, {
      userId: session.user.id,
      plan: parsed.data.plan,
      locale: parsed.data.locale,
      consentAt: new Date(),
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof BillingError && error.code === "store_subscription") return NextResponse.json({ error: "STORE_SUBSCRIPTION" }, { status: 409 });
    if (error instanceof BillingError && error.code !== "user_missing") return NextResponse.json({ error: "PAYMENTS_OFF" }, { status: 503 });
    console.error("[billing] checkout failed", error);
    return NextResponse.json({ error: "CHECKOUT_FAILED" }, { status: 502 });
  }
}
