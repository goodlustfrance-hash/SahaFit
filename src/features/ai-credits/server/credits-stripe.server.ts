import { AI_CREDIT_PACKS, isAiCreditPackId } from "../model/credits";
import { grantCredits } from "./credits.server";

import type Stripe from "stripe";
import type { AiCreditPackId } from "../model/credits";

import { getStripe } from "@/features/billing/server/stripe.server";
import { ensureCustomer, stripeLocale } from "@/features/billing/server/billing.server";
import { env } from "@/env";

/**
 * AI credits bought on the site: a one-time Stripe Checkout payment (no subscription), the pack in its metadata. The
 * webhook credits the member once the payment is made (checkout.session.completed, or async_payment_succeeded for a
 * payment confirmed later), keyed by the checkout session's id.
 */

export const CREDITS_METADATA_KIND = "ai_credits";

const appUrl = () => env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
const profileUrl = (locale: string, query = "") => `${appUrl()}/${locale}/profile${query}#credits`;

export interface CreditsCheckoutRequest {
  userId: string;
  pack: AiCreditPackId;
  locale: string;
  /** When the member accepted the terms of sale and asked for immediate access (withdrawal waived). */
  consentAt: Date;
}

export async function createCreditsCheckoutUrl(stripe: Stripe, request: CreditsCheckoutRequest): Promise<string> {
  const pack = AI_CREDIT_PACKS[request.pack];
  const customer = await ensureCustomer(stripe, request.userId);
  const automaticTax = env.STRIPE_AUTOMATIC_TAX;
  const metadata = { kind: CREDITS_METADATA_KIND, userId: request.userId, pack: pack.id, consent_at: request.consentAt.toISOString() };
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer,
    client_reference_id: request.userId,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: pack.priceCents,
          // Prices are shown taxes included
          tax_behavior: "inclusive",
          product_data: { name: `SahaFit · ${pack.credits} crédits IA`, metadata: { kind: CREDITS_METADATA_KIND, pack: pack.id } },
        },
      },
    ],
    metadata,
    payment_intent_data: { metadata },
    automatic_tax: { enabled: automaticTax },
    ...(automaticTax ? { billing_address_collection: "required" as const, customer_update: { address: "auto" as const, name: "auto" as const } } : {}),
    locale: stripeLocale(request.locale),
    success_url: profileUrl(request.locale, "?credits=success&session_id={CHECKOUT_SESSION_ID}"),
    cancel_url: profileUrl(request.locale),
  });
  if (!session.url) throw new Error("Stripe gave no checkout address");
  return session.url;
}

/** Credits the pack of a paid credits checkout; "ignored" for any other checkout or one not paid yet. */
export async function grantStripeCreditsCheckout(session: Stripe.Checkout.Session): Promise<"granted" | "duplicate" | "ignored"> {
  const { kind, userId, pack } = session.metadata ?? {};
  if (session.mode !== "payment" || kind !== CREDITS_METADATA_KIND || !userId || !isAiCreditPackId(pack)) return "ignored";
  if (session.payment_status !== "paid") return "ignored";
  return grantCredits({
    userId,
    source: "stripe",
    externalId: session.id,
    pack,
    credits: AI_CREDIT_PACKS[pack].credits,
    amountCents: session.amount_total,
    currency: session.currency,
  });
}

/**
 * Back from Stripe Checkout: the pack is credited at once from the session (the webhook may come a few seconds later),
 * after checking that the session belongs to the member. "pending" while it cannot be read or is not paid yet.
 */
export async function confirmCreditsCheckout(userId: string, sessionId: string): Promise<"success" | "pending"> {
  const stripe = getStripe();
  if (!stripe) return "pending";
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.client_reference_id !== userId || session.metadata?.userId !== userId) return "pending";
    return (await grantStripeCreditsCheckout(session)) === "ignored" ? "pending" : "success";
  } catch (error) {
    console.error("[billing] credits checkout return", error);
    return "pending";
  }
}
