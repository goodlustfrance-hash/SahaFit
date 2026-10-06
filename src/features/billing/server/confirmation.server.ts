import { locales } from "locales/types";
import { SubscriptionConfirmedEmail } from "@emails/SubscriptionConfirmedEmail";

import { discountedCents, PLANS } from "../model/plans";
import { saveSubscription } from "./sync.server";

import type Stripe from "stripe";
import type { SubscriptionConfirmedEmailProps } from "@emails/SubscriptionConfirmedEmail";
import type { PlanKey } from "../model/plans";

import { prisma } from "@/shared/lib/prisma";
import { sendEmail } from "@/shared/lib/mail/sendEmail";
import { env } from "@/env";

const PLAN_NAMES: Record<PlanKey, string> = {
  premium_monthly: "SahaFit Premium mensuel",
  premium_yearly: "SahaFit Premium annuel",
  coach_starter: "SahaFit Coach Starter",
  coach_pro: "SahaFit Coach Pro",
  coach_elite: "SahaFit Coach Elite",
};

const euros = (cents: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);
const longDay = (seconds: number | null | undefined, withTime = false) =>
  typeof seconds === "number" && seconds > 0
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", ...(withTime ? { timeStyle: "short" as const } : {}), timeZone: "Europe/Paris" }).format(
        new Date(seconds * 1000),
      )
    : null;

/** The coupon of a promotion code the member typed at checkout, as Stripe applied it (retrieved with its discounts). */
function promotionCoupon(subscription: Stripe.Subscription): Stripe.Coupon | null {
  for (const discount of subscription.discounts ?? []) {
    const coupon = typeof discount === "string" ? null : discount.source?.coupon;
    if (coupon && typeof coupon !== "string") return coupon;
  }
  return null;
}

/** The price with a promotion code: the reduced amount, for how long, then the usual price. */
function promotionPrice(amount: number, interval: string, coupon: Stripe.Coupon): string | null {
  const reduced = coupon.percent_off
    ? Math.round((amount * (100 - coupon.percent_off)) / 100)
    : coupon.amount_off && (coupon.currency ?? "eur") === "eur"
      ? Math.max(0, amount - coupon.amount_off)
      : null;
  if (reduced === null || reduced === amount) return null;
  const regular = `${euros(amount)} / ${interval}`;
  if (coupon.duration === "forever") return `${euros(reduced)} / ${interval}`;
  if (coupon.duration === "once") return `${euros(reduced)} la première échéance, puis ${regular}`;
  const months = coupon.duration_in_months ?? 1;
  return `${euros(reduced)} / ${interval} pendant ${months} mois, puis ${regular}`;
}

/** What the confirmation e-mail says about the subscription, as Stripe has it (price paid, trial, next payment). */
export function confirmationDetails(plan: PlanKey, subscription: Stripe.Subscription) {
  const item = subscription.items.data[0];
  const amount = item?.price.unit_amount ?? PLANS[plan].amountCents;
  const discount = Number(subscription.metadata?.discount);
  const discountPercent = Number.isFinite(discount) && discount > 0 ? discount : null;
  const interval = (item?.price.recurring?.interval ?? PLANS[plan].interval) === "year" ? "an" : "mois";
  const trialing = subscription.status === "trialing";
  // The student discount, or else a promotion code typed at checkout (Stripe never takes both)
  const coupon = discountPercent ? null : promotionCoupon(subscription);
  return {
    planName: PLAN_NAMES[plan],
    price:
      (coupon && promotionPrice(amount, interval, coupon)) ?? `${euros(discountPercent ? discountedCents(amount) : amount)} / ${interval}`,
    // A trial can last 24 hours: its end shows the time too
    trialEnd: trialing ? longDay(subscription.trial_end, true) : null,
    nextPayment: trialing ? null : longDay(item?.current_period_end),
    discountPercent,
  } satisfies Partial<SubscriptionConfirmedEmailProps>;
}

async function sendConfirmation(userId: string, plan: PlanKey, subscription: Stripe.Subscription) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, firstName: true, name: true, locale: true } });
  if (!user?.email) return;
  const locale = locales.find((code) => code === user.locale) ?? "fr";
  const appUrl = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  const details = confirmationDetails(plan, subscription);
  const firstName = user.firstName || user.name?.split(" ")[0] || null;
  const subscriptionUrl = `${appUrl}/${locale}/abonnement`;
  await sendEmail({
    to: user.email,
    subject: `Ton abonnement ${details.planName} est activé`,
    text:
      `Ton abonnement ${details.planName} est activé (${details.price} TTC). ` +
      (details.trialEnd ? `Essai gratuit jusqu'au ${details.trialEnd} : rien n'est prélevé avant. ` : "") +
      `Factures, carte et résiliation : ${subscriptionUrl}`,
    react: SubscriptionConfirmedEmail({ ...details, firstName, subscriptionUrl, termsUrl: `${appUrl}/${locale}/legal/sales` }),
  });
}

/**
 * Fetches the subscription from Stripe and saves it; the first time SahaFit sees it in force, the member gets the
 * confirmation e-mail (Stripe sends nothing when a free trial starts). A paid plan first seen "incomplete" (the card
 * payment, 3-D Secure) gets it once the payment goes through. The e-mail never makes the sync fail: the subscription
 * is saved whatever happens to it.
 */
export async function syncSubscriptionAndConfirm(stripe: Stripe, subscriptionId: string) {
  const subscription = await stripe.subscriptions.retrieve(subscriptionId, { expand: ["discounts.source.coupon"] });
  const saved = await saveSubscription(subscription);
  if (saved?.becameLive) {
    await sendConfirmation(saved.userId, saved.plan, subscription).catch((error) =>
      console.error("[billing] confirmation e-mail not sent", subscription.id, error),
    );
  }
  return saved;
}
