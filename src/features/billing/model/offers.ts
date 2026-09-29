import { planFromLookupKey, PLAN_KEYS, PLANS, STRIPE_PRODUCT_ID } from "./plans";

import type { PlanKey, ProductKey } from "./plans";

/**
 * What each offer costs and how long its free trial lasts, as Stripe has it: the price behind the plan's lookup key, and
 * the trial length written on the product (metadata). The admin "Paiements" page changes both; model/plans.ts only gives
 * the defaults of a new catalogue.
 */

export interface PlanOffer {
  amountCents: number;
  /** 0 = no trial, 1 = 24 hours, up to TRIAL_DAYS_MAX. */
  trialDays: number;
}
export type Offers = Record<PlanKey, PlanOffer>;

export const TRIAL_DAYS_MAX = 7;
export const TRIAL_METADATA_KEY = "sahafit_trial_days";

/** Who a trial length applies to: every Premium plan, or every coach plan. */
export type TrialAudience = "athlete" | "coach";
export const TRIAL_AUDIENCE_PRODUCTS: Record<TrialAudience, ProductKey[]> = {
  athlete: ["premium"],
  coach: ["coach_starter", "coach_pro", "coach_elite"],
};

export const DEFAULT_OFFERS: Offers = Object.fromEntries(
  PLAN_KEYS.map((plan) => [plan, { amountCents: PLANS[plan].amountCents, trialDays: PLANS[plan].trialDays }]),
) as Offers;

/** A trial length read from Stripe metadata: a whole number of days from 0 to TRIAL_DAYS_MAX, else null. */
export function trialDaysFrom(value: unknown): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const days = Number(value);
  return Number.isInteger(days) && days >= 0 && days <= TRIAL_DAYS_MAX ? days : null;
}

type PriceLike = { lookup_key: string | null; unit_amount: number | null };
type ProductLike = { id: string; metadata?: Record<string, string> | null };

/** The offers from the active Stripe prices and the products; the defaults fill what Stripe does not have. */
export function offersFrom(prices: readonly PriceLike[], products: readonly ProductLike[]): Offers {
  const offers = Object.fromEntries(PLAN_KEYS.map((plan) => [plan, { ...DEFAULT_OFFERS[plan] }])) as Offers;
  for (const price of prices) {
    const plan = planFromLookupKey(price.lookup_key);
    if (plan && typeof price.unit_amount === "number") offers[plan].amountCents = price.unit_amount;
  }
  for (const plan of PLAN_KEYS) {
    const product = products.find((candidate) => candidate.id === STRIPE_PRODUCT_ID[PLANS[plan].product]);
    const days = trialDaysFrom(product?.metadata?.[TRIAL_METADATA_KEY]);
    if (days !== null) offers[plan].trialDays = days;
  }
  return offers;
}

/** A price typed by the admin, "14,99" or "14.99", in cents; null when it is not a price of 0.50 € to 999.99 €. */
export function parseEuros(text: string): number | null {
  const match = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(text.trim().replace(/\s|€/g, ""));
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents >= 50 ? cents : null;
}

/** "Pas d'essai", "24 heures", "3 jours". */
export const trialDaysLabel = (days: number) => (days === 0 ? "Pas d'essai" : days === 1 ? "24 heures" : `${days} jours`);
