import { Prisma } from "@prisma/client";

import { isCoachPlan, isPlanKey, planFromLookupKey } from "../model/plans";
import { LIVE_STATUSES } from "../model/access";
import { isStripeMissing } from "./stripe-error";

import type Stripe from "stripe";
import type { PlanKey } from "../model/plans";

import { prisma } from "@/shared/lib/prisma";

/**
 * Copies a Stripe subscription into stripe_subscriptions. Always from the subscription as Stripe has it now (fetched
 * again, never from an event payload), so events received twice or out of order give the same result.
 */

const toDate = (seconds: number | null | undefined) => (typeof seconds === "number" && seconds > 0 ? new Date(seconds * 1000) : null);
const idOf = (value: string | { id: string } | null | undefined) => (typeof value === "string" ? value : (value?.id ?? null));

/** The SahaFit plan of a subscription: its price lookup key, else the metadata written at the checkout. */
export function planOfSubscription(subscription: Stripe.Subscription): PlanKey | null {
  const price = subscription.items.data[0]?.price;
  const fromPrice = planFromLookupKey(price?.lookup_key) ?? price?.metadata?.sahafit_plan;
  if (isPlanKey(fromPrice)) return fromPrice;
  const fromMetadata = subscription.metadata?.plan;
  return isPlanKey(fromMetadata) ? fromMetadata : null;
}

/** The member of a subscription: the customer SahaFit created for them, else the user id written at the checkout. */
async function userIdOf(subscription: Stripe.Subscription): Promise<string | null> {
  const customerId = idOf(subscription.customer);
  if (customerId) {
    const user = await prisma.user.findUnique({ where: { stripeCustomerId: customerId }, select: { id: true } });
    if (user) return user.id;
  }
  const fromMetadata = subscription.metadata?.userId;
  if (!fromMetadata) return null;
  const user = await prisma.user.findUnique({ where: { id: fromMetadata }, select: { id: true } });
  return user?.id ?? null;
}

/** A coach plan makes the account a coach account (the coach area, the logo and sending programs follow). */
async function markAsCoach(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { onboardingPreferences: true } });
  const current = user?.onboardingPreferences;
  const preferences = current && typeof current === "object" && !Array.isArray(current) ? (current as Record<string, unknown>) : {};
  if (preferences.accountType === "coach") return;
  await prisma.user.update({
    where: { id: userId },
    data: { onboardingPreferences: { ...preferences, accountType: "coach" } as Prisma.InputJsonValue },
  });
}

/** `created`: SahaFit sees this subscription for the first time (its confirmation e-mail can leave, once). */
/** `becameLive`: SahaFit sees it in force for the first time (just created in force, or out of "incomplete"). */
export type SavedSubscription = { userId: string; plan: PlanKey; created: boolean; becameLive: boolean };

export async function saveSubscription(subscription: Stripe.Subscription): Promise<SavedSubscription | null> {
  const plan = planOfSubscription(subscription);
  const userId = await userIdOf(subscription);
  const customerId = idOf(subscription.customer);
  const item = subscription.items.data[0];
  if (!plan || !userId || !customerId || !item) {
    console.warn("[billing] subscription not linked to a SahaFit plan or member", subscription.id);
    return null;
  }
  const discount = Number(subscription.metadata?.discount);
  const data = {
    userId,
    customerId,
    plan,
    priceId: item.price.id,
    status: subscription.status,
    currentPeriodEnd: toDate(item.current_period_end),
    // Cancelled in the portal: at the end of the period (cancel_at_period_end) or at a date (cancel_at)
    cancelAtPeriodEnd: subscription.cancel_at_period_end || subscription.cancel_at !== null,
    trialEnd: toDate(subscription.trial_end),
    discountPercent: Number.isFinite(discount) && discount > 0 ? discount : null,
  };
  // Create first: when the webhook and the return from the checkout arrive together, only one of them creates the row
  const live = LIVE_STATUSES.includes(subscription.status);
  let created = true;
  let becameLive = live;
  try {
    await prisma.stripeSubscription.create({ data: { id: subscription.id, ...data } });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    created = false;
    // Out of "incomplete" (a paid plan waiting for its card payment): only one of the callers makes that switch
    becameLive = live && (await prisma.stripeSubscription.updateMany({ where: { id: subscription.id, status: "incomplete" }, data })).count === 1;
    // Stripe never puts a subscription back to "incomplete": a snapshot read before the payment must not undo the switch
    // (a later sync would then see it leave "incomplete" again and send a second e-mail)
    await prisma.stripeSubscription.updateMany({
      where: { id: subscription.id, ...(subscription.status === "incomplete" ? { status: "incomplete" } : {}) },
      data,
    });
  }
  // The customer of a member who paid before SahaFit stored it (created by the checkout itself)
  await prisma.user.updateMany({ where: { id: userId, stripeCustomerId: null }, data: { stripeCustomerId: customerId } });
  if (isCoachPlan(plan) && live) await markAsCoach(userId);
  return { userId, plan, created, becameLive };
}

/**
 * Drops a customer the current Stripe key does not know: made in test mode before the switch to live payments, or on
 * another Stripe account. Its subscriptions are not billed here, so they must neither give access nor use the trial up.
 */
export async function forgetCustomer(customerId: string) {
  await prisma.stripeSubscription.deleteMany({ where: { customerId } });
  await prisma.user.updateMany({ where: { stripeCustomerId: customerId }, data: { stripeCustomerId: null } });
}

/**
 * Every subscription of a customer (the admin "resync"). A customer unknown to the current key is forgotten:
 * `forgotten` is then true.
 */
export async function syncCustomer(stripe: Stripe, customerId: string) {
  const saved: SavedSubscription[] = [];
  try {
    for await (const subscription of stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100 })) {
      const result = await saveSubscription(subscription);
      if (result) saved.push(result);
    }
  } catch (error) {
    if (!isStripeMissing(error)) throw error;
    await forgetCustomer(customerId);
    return { saved, forgotten: true };
  }
  return { saved, forgotten: false };
}
