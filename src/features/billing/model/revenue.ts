import { isPlanKey, PLANS } from "./plans";

/**
 * Monthly revenue of the subscriptions (admin "Paiements"), in cents: active and past due ones only (a free trial
 * brings nothing yet), a yearly price counted as a twelfth, the student discount taken off. Each subscription counts at
 * the price it pays (`prices`, from Stripe: a subscriber keeps an older price), else at the default price of its plan.
 */
type Billed = { plan: string; status: string; discountPercent: number | null; priceId?: string };
export type PaidPrice = { amountCents: number; interval: "month" | "year" };

export function monthlyRevenueCents(subscriptions: readonly Billed[], prices: ReadonlyMap<string, PaidPrice> = new Map()): number {
  let total = 0;
  for (const subscription of subscriptions) {
    if (!isPlanKey(subscription.plan) || (subscription.status !== "active" && subscription.status !== "past_due")) continue;
    const price = (subscription.priceId && prices.get(subscription.priceId)) || PLANS[subscription.plan];
    const monthly = price.interval === "year" ? price.amountCents / 12 : price.amountCents;
    total += monthly * (1 - (subscription.discountPercent ?? 0) / 100);
  }
  return Math.round(total);
}
