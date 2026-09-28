import { isPlanKey, PLANS } from "./plans";

/**
 * Monthly revenue of the subscriptions (admin "Paiements"), in cents: active and past due ones only (a free trial
 * brings nothing yet), a yearly price counted as a twelfth, the student discount taken off.
 */
type Billed = { plan: string; status: string; discountPercent: number | null };

export function monthlyRevenueCents(subscriptions: readonly Billed[]): number {
  let total = 0;
  for (const subscription of subscriptions) {
    if (!isPlanKey(subscription.plan) || (subscription.status !== "active" && subscription.status !== "past_due")) continue;
    const plan = PLANS[subscription.plan];
    const monthly = plan.interval === "year" ? plan.amountCents / 12 : plan.amountCents;
    total += monthly * (1 - (subscription.discountPercent ?? 0) / 100);
  }
  return Math.round(total);
}
