import { isCoachPlan, PLANS, STUDENT_COUPON_ID, STUDENT_DISCOUNT_PERCENT } from "../model/plans";
import { appReturnPageUrl } from "../model/app-return";
import { isUnpaidTrial, LIVE_STATUSES } from "../model/access";
import { forgetCustomer } from "./sync.server";
import { getStripe } from "./stripe.server";
import { isStripeMissing } from "./stripe-error";
import { getOffers } from "./offer.server";
import { findPortalConfiguration, findPrice } from "./catalog.server";
import { getAccess } from "./access.server";

import type Stripe from "stripe";
import type { PlanKey } from "../model/plans";

import { prisma } from "@/shared/lib/prisma";
import { env } from "@/env";

/**
 * Checkout and customer portal of the SahaFit subscriptions (Stripe hosted pages: the card never reaches SahaFit).
 */

export type BillingErrorCode = "not_configured" | "price_missing" | "user_missing" | "store_subscription";

export class BillingError extends Error {
  constructor(readonly code: BillingErrorCode) {
    super(code);
  }
}

/** Stripe pages in the member's language when Stripe has it (no Arabic: the browser's language then). */
export function stripeLocale(locale: string): "fr" | "en" | "es" | "pt" | "ru" | "zh" | "auto" {
  if (locale === "zh-CN") return "zh";
  return (["fr", "en", "es", "pt", "ru"] as const).find((value) => value === locale) ?? "auto";
}

const appUrl = () => env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
export const subscriptionPageUrl = (locale: string, query = "") => `${appUrl()}/${locale}/abonnement${query}`;

/**
 * Where Stripe sends the member back. `returnToApp`: the Android app asked (its user agent), and Stripe runs in a Chrome
 * tab that is usually not signed in: the end is a page without session that opens the app again (model/app-return.ts).
 */
export interface StripeReturnOptions {
  returnToApp?: boolean;
}

/**
 * The Stripe customer SahaFit stored for the member, when the current key knows it. One made with another key (test mode
 * before the live payments, another Stripe account) is forgotten with its subscriptions, and null is returned.
 */
async function knownCustomer(stripe: Stripe, customerId: string | null): Promise<string | null> {
  if (!customerId) return null;
  try {
    const customer = await stripe.customers.retrieve(customerId);
    if (!customer.deleted) return customerId;
  } catch (error) {
    if (!isStripeMissing(error)) throw error;
  }
  await forgetCustomer(customerId);
  return null;
}

/** The Stripe customer of a member, created once (the idempotency key stops a double click from making two). */
export async function ensureCustomer(stripe: Stripe, userId: string): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, stripeCustomerId: true },
  });
  if (!user) throw new BillingError("user_missing");
  const known = await knownCustomer(stripe, user.stripeCustomerId);
  if (known) return known;
  // A new key after a forgotten customer: the first key would give that one back for 24 hours
  const idempotencyKey = `sahafit-customer-${user.id}${user.stripeCustomerId ? `-after-${user.stripeCustomerId}` : ""}`;
  const customer = await stripe.customers.create(
    { email: user.email, name: user.name || undefined, metadata: { userId: user.id } },
    { idempotencyKey },
  );
  await prisma.user.updateMany({ where: { id: user.id, stripeCustomerId: null }, data: { stripeCustomerId: customer.id } });
  const saved = await prisma.user.findUnique({ where: { id: user.id }, select: { stripeCustomerId: true } });
  return saved?.stripeCustomerId ?? customer.id;
}

/**
 * The member follows a program of a coach whose plan gives the students -20 % on Premium (Pro or Elite, paid on the
 * website or in the app: an administrator's programs give nothing). The coach's plan must be paid: a free trial, or
 * the failed payment after it, gives nothing (the discount lasts for ever).
 */
export async function hasStudentDiscount(userId: string): Promise<boolean> {
  const enrollments = await prisma.userProgramEnrollment.findMany({
    where: { userId, program: { ownerId: { not: null } } },
    select: { program: { select: { ownerId: true } } },
  });
  const owners = enrollments.map((enrollment) => enrollment.program.ownerId);
  const coaches = [...new Set(owners.filter((id): id is string => Boolean(id) && id !== userId))];
  for (const coachId of coaches) {
    const { subscription, coachPlan } = await getAccess(coachId);
    const paidCoachPlan = subscription && isCoachPlan(subscription.plan) && subscription.plan === coachPlan && !isUnpaidTrial(subscription);
    if (paidCoachPlan && PLANS[coachPlan].studentDiscount) return true;
  }
  return false;
}

export async function createPortalUrl(stripe: Stripe, userId: string, locale: string, options: StripeReturnOptions = {}): Promise<string> {
  const customer = await ensureCustomer(stripe, userId);
  const configuration = await findPortalConfiguration(stripe);
  const session = await stripe.billingPortal.sessions.create({
    customer,
    // ?from=portal: the offers page counts no new view on the way back (offersViewLabel)
    return_url: options.returnToApp ? appReturnPageUrl(appUrl(), locale, "portal") : subscriptionPageUrl(locale, "?from=portal"),
    locale: stripeLocale(locale),
    ...(configuration ? { configuration } : {}),
  });
  return session.url;
}

/** Closes the member's subscription Checkout pages still open. Best effort: a page that cannot be closed stays. */
async function expireOpenCheckouts(stripe: Stripe, customer: string): Promise<void> {
  try {
    const open = await stripe.checkout.sessions.list({ customer, status: "open", limit: 20 });
    for (const session of open.data) {
      if (session.mode === "subscription") await stripe.checkout.sessions.expire(session.id).catch(() => undefined);
    }
  } catch (error) {
    console.error("[billing] open checkouts not closed", error);
  }
}

export interface CheckoutRequest extends StripeReturnOptions {
  userId: string;
  plan: PlanKey;
  locale: string;
  /** When the member accepted the terms of sale and asked for immediate access (no withdrawal period). */
  consentAt: Date;
}

/**
 * A Stripe Checkout page for `plan`. A member who already has a subscription in force is sent to the portal instead
 * (to switch plan there), never to a second subscription.
 */
export async function createCheckoutUrl(stripe: Stripe, request: CheckoutRequest): Promise<{ url: string; kind: "checkout" | "portal" }> {
  const { userId, plan, locale } = request;
  // First: it forgets the subscriptions made with another key (test mode), which must not send the member to the portal
  // nor use their trial up
  // A subscription bought in the store app is changed in the store, never doubled by a Stripe one
  const storeLive = await prisma.storeSubscription.count({ where: { userId, status: { in: [...LIVE_STATUSES] } } });
  if (storeLive > 0) throw new BillingError("store_subscription");
  const customer = await ensureCustomer(stripe, userId);
  const previous = await prisma.stripeSubscription.findMany({ where: { userId }, select: { status: true } });
  if (previous.some((subscription) => LIVE_STATUSES.includes(subscription.status))) {
    return { url: await createPortalUrl(stripe, userId, locale, request), kind: "portal" };
  }
  const price = await findPrice(stripe, plan);
  if (!price) throw new BillingError("price_missing");
  // A Checkout page opened earlier (another tab, another plan) is closed: paying both would make two billed subscriptions
  await expireOpenCheckouts(stripe, customer);
  const definition = PLANS[plan];
  const discount = definition.product === "premium" && (await hasStudentDiscount(userId));
  // One free trial per member, of the length the admin set (0 = none, 1 = 24 hours)
  const trialDays = (await getOffers())[plan].trialDays;
  const trial = previous.length === 0 && trialDays > 0;
  const automaticTax = env.STRIPE_AUTOMATIC_TAX;
  const metadata = {
    userId,
    plan,
    consent_at: request.consentAt.toISOString(),
    ...(discount ? { discount: String(STUDENT_DISCOUNT_PERCENT) } : {}),
  };

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: userId,
    line_items: [{ price: price.id, quantity: 1 }],
    subscription_data: { metadata, ...(trial ? { trial_period_days: trialDays } : {}) },
    metadata,
    // Stripe refuses a coupon and promotion codes together
    ...(discount ? { discounts: [{ coupon: STUDENT_COUPON_ID }] } : { allow_promotion_codes: true }),
    automatic_tax: { enabled: automaticTax },
    ...(automaticTax ? { billing_address_collection: "required" as const, customer_update: { address: "auto" as const, name: "auto" as const } } : {}),
    locale: stripeLocale(locale),
    success_url: request.returnToApp
      ? appReturnPageUrl(appUrl(), locale, "checkout", "success")
      : subscriptionPageUrl(locale, "?checkout=success&session_id={CHECKOUT_SESSION_ID}"),
    cancel_url: request.returnToApp ? appReturnPageUrl(appUrl(), locale, "checkout", "cancel") : subscriptionPageUrl(locale, "?checkout=cancel"),
  });
  if (!session.url) throw new BillingError("not_configured");
  return { url: session.url, kind: "checkout" };
}

/**
 * Cancels at once every Stripe subscription still billed for this member (their account is being deleted). Throws when
 * one is billed and Stripe cannot be reached: the account must not disappear while its card keeps being charged.
 */
export async function cancelStripeSubscriptions(userId: string): Promise<number> {
  const billed = await prisma.stripeSubscription.findMany({
    where: { userId, status: { notIn: ["canceled", "incomplete_expired"] } },
    select: { id: true },
  });
  if (billed.length === 0) return 0;
  const stripe = getStripe();
  if (!stripe) throw new BillingError("not_configured");
  for (const { id } of billed) {
    try {
      await stripe.subscriptions.cancel(id);
    } catch (error) {
      // Already cancelled or deleted on Stripe's side: nothing is billed any more
      if ((error as { code?: string }).code !== "resource_missing") throw error;
    }
  }
  return billed.length;
}
