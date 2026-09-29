import { locales } from "locales/types";
import { SubscriptionConfirmedEmail } from "@emails/SubscriptionConfirmedEmail";

import { discountedCents, PLANS } from "../model/plans";
import { LIVE_STATUSES } from "../model/access";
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

/** What the confirmation e-mail says about the subscription, as Stripe has it (price paid, trial, next payment). */
export function confirmationDetails(plan: PlanKey, subscription: Stripe.Subscription) {
  const item = subscription.items.data[0];
  const amount = item?.price.unit_amount ?? PLANS[plan].amountCents;
  const discount = Number(subscription.metadata?.discount);
  const discountPercent = Number.isFinite(discount) && discount > 0 ? discount : null;
  const interval = (item?.price.recurring?.interval ?? PLANS[plan].interval) === "year" ? "an" : "mois";
  const trialing = subscription.status === "trialing";
  return {
    planName: PLAN_NAMES[plan],
    price: `${euros(discountPercent ? discountedCents(amount) : amount)} / ${interval}`,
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
 * confirmation e-mail (Stripe sends nothing when a free trial starts). The e-mail never makes the sync fail: the
 * subscription is saved whatever happens to it.
 */
export async function syncSubscriptionAndConfirm(stripe: Stripe, subscriptionId: string) {
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const saved = await saveSubscription(subscription);
  if (saved?.created && LIVE_STATUSES.includes(subscription.status)) {
    await sendConfirmation(saved.userId, saved.plan, subscription).catch((error) =>
      console.error("[billing] confirmation e-mail not sent", subscription.id, error),
    );
  }
  return saved;
}
