import { NextRequest, NextResponse } from "next/server";

import type Stripe from "stripe";

import { getStripe } from "@/features/billing/server/stripe.server";
import { syncSubscriptionAndConfirm } from "@/features/billing/server/confirmation.server";
import { grantStripeCreditsCheckout, restoreStripeCredits, revokeStripeCredits } from "@/features/ai-credits/server/credits-stripe.server";
import { env } from "@/env";


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SUBSCRIPTION_EVENTS = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
]);

/**
 * POST /api/stripe/webhook — Stripe events, signed with STRIPE_WEBHOOK_SECRET (refused otherwise). The subscription is
 * always fetched again from Stripe before it is saved (sync.server.ts). A 500 makes Stripe retry later.
 * Events to select in the Stripe dashboard: checkout.session.completed, checkout.session.async_payment_succeeded (AI
 * credits paid later), customer.subscription.* (created, updated, deleted, paused, resumed), and charge.refunded and
 * charge.dispute.created (the credits of a refunded or disputed pack are taken back), charge.dispute.closed (given back
 * when the dispute is won).
 */
export async function POST(req: NextRequest) {
  const stripe = getStripe();
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return NextResponse.json({ error: "PAYMENTS_OFF" }, { status: 503 });

  const signature = req.headers.get("stripe-signature");
  const payload = await req.text();
  let event: Stripe.Event;
  try {
    if (!signature) throw new Error("missing signature");
    event = stripe.webhooks.constructEvent(payload, signature, secret);
  } catch {
    return NextResponse.json({ error: "INVALID_SIGNATURE" }, { status: 400 });
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const subscription = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
      if (session.mode === "subscription" && subscription) await syncSubscriptionAndConfirm(stripe, subscription);
      // AI credits: credited once paid (the same session is never credited twice)
      if (session.mode === "payment") await grantStripeCreditsCheckout(session);
    } else if (event.type === "checkout.session.async_payment_succeeded") {
      await grantStripeCreditsCheckout(event.data.object);
    } else if (event.type === "charge.refunded" || event.type === "charge.dispute.created") {
      // A refund in full, or a chargeback: an AI credits pack loses its credits (a subscription's are handled by Stripe).
      // A bank's mere inquiry ("warning_" disputes) withdraws nothing: the credits stay.
      const object = event.data.object;
      const takesMoney =
        event.type === "charge.refunded" ? (object as Stripe.Charge).refunded : !(object as Stripe.Dispute).status.startsWith("warning_");
      const paymentIntent = typeof object.payment_intent === "string" ? object.payment_intent : object.payment_intent?.id;
      if (takesMoney && paymentIntent) await revokeStripeCredits(stripe, paymentIntent);
    } else if (event.type === "charge.dispute.closed") {
      // A chargeback SahaFit won: the pack's credits come back
      const dispute = event.data.object;
      const paymentIntent = typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id;
      if (dispute.status === "won" && paymentIntent) await restoreStripeCredits(stripe, paymentIntent);
    } else if (SUBSCRIPTION_EVENTS.has(event.type)) {
      await syncSubscriptionAndConfirm(stripe, (event.data.object as Stripe.Subscription).id);
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[billing] webhook failed", event.type, event.id, error);
    return NextResponse.json({ error: "SYNC_FAILED" }, { status: 500 });
  }
}
