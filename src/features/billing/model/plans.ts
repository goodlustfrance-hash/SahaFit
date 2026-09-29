/**
 * The SahaFit offers, the single source of the prices shown in the app and of the Stripe catalogue (the admin
 * "Paiements" page creates the Stripe products and prices from this list).
 *
 * - Athletes: Premium, monthly or yearly, 7 days free.
 * - Coaches: Starter (5 students), Pro (30), Elite (unlimited), monthly, 7 days free. Every coach plan includes Premium
 *   for the coach, and Pro and Elite give their students -20 % on Premium (they become the app's ambassadors).
 *
 * Amounts are in cents, taxes included (the Stripe prices are created "inclusive"). They are the defaults of a new Stripe
 * catalogue only: the admin "Paiements" page changes the prices and the trial length afterwards, in Stripe, and the site
 * shows what Stripe has (model/offers.ts). New subscribers pay a new price, current subscribers keep theirs.
 */

export type PlanKey = "premium_monthly" | "premium_yearly" | "coach_starter" | "coach_pro" | "coach_elite";
export type CoachPlanKey = Extract<PlanKey, `coach_${string}`>;
export type ProductKey = "premium" | CoachPlanKey;

export interface Plan {
  key: PlanKey;
  product: ProductKey;
  audience: "athlete" | "coach";
  amountCents: number;
  interval: "month" | "year";
  trialDays: number;
  /** Coach plans: students the coach can follow (null = unlimited). 0 for athlete plans. */
  maxStudents: number | null;
  /** Coach plans whose students get STUDENT_DISCOUNT_PERCENT off Premium. */
  studentDiscount: boolean;
}

export const CURRENCY = "eur";
export const STUDENT_DISCOUNT_PERCENT = 20;

export const PLANS: Record<PlanKey, Plan> = {
  premium_monthly: {
    key: "premium_monthly",
    product: "premium",
    audience: "athlete",
    amountCents: 1299,
    interval: "month",
    trialDays: 7,
    maxStudents: 0,
    studentDiscount: false,
  },
  premium_yearly: {
    key: "premium_yearly",
    product: "premium",
    audience: "athlete",
    amountCents: 8999,
    interval: "year",
    trialDays: 7,
    maxStudents: 0,
    studentDiscount: false,
  },
  coach_starter: {
    key: "coach_starter",
    product: "coach_starter",
    audience: "coach",
    amountCents: 2999,
    interval: "month",
    trialDays: 7,
    maxStudents: 5,
    studentDiscount: false,
  },
  coach_pro: {
    key: "coach_pro",
    product: "coach_pro",
    audience: "coach",
    amountCents: 5999,
    interval: "month",
    trialDays: 7,
    maxStudents: 30,
    studentDiscount: true,
  },
  coach_elite: {
    key: "coach_elite",
    product: "coach_elite",
    audience: "coach",
    amountCents: 11999,
    interval: "month",
    trialDays: 7,
    maxStudents: null,
    studentDiscount: true,
  },
};

export const PLAN_KEYS = ["premium_monthly", "premium_yearly", "coach_starter", "coach_pro", "coach_elite"] as const satisfies readonly PlanKey[];
export const COACH_PLAN_ORDER: CoachPlanKey[] = ["coach_starter", "coach_pro", "coach_elite"];

export const isPlanKey = (value: unknown): value is PlanKey => typeof value === "string" && value in PLANS;
export const isCoachPlan = (key: PlanKey | null | undefined): key is CoachPlanKey => key === "coach_starter" || key === "coach_pro" || key === "coach_elite";

/** Stripe identifiers, fixed so that the setup finds what it created before (never duplicates). */
export const STRIPE_PRODUCT_ID: Record<ProductKey, string> = {
  premium: "sahafit_premium",
  coach_starter: "sahafit_coach_starter",
  coach_pro: "sahafit_coach_pro",
  coach_elite: "sahafit_coach_elite",
};
export const priceLookupKey = (key: PlanKey) => `sahafit_${key}`;
export const STUDENT_COUPON_ID = "SAHAFIT_COACH_STUDENT_20";

/** The plan of a Stripe price, from its lookup key (null for a price SahaFit did not create). */
export function planFromLookupKey(lookupKey: string | null | undefined): PlanKey | null {
  if (!lookupKey?.startsWith("sahafit_")) return null;
  const key = lookupKey.slice("sahafit_".length);
  return isPlanKey(key) ? key : null;
}

/** Monthly equivalent of a yearly price, in cents, rounded down (89.99 € / year = 7.49 € / month). */
export const monthlyEquivalentCents = (plan: Pick<Plan, "interval" | "amountCents">) =>
  plan.interval === "year" ? Math.floor(plan.amountCents / 12) : plan.amountCents;

/** Saving of the yearly Premium against twelve months, in percent (42 % with the default prices). */
export function yearlySavingPercent(
  monthlyCents = PLANS.premium_monthly.amountCents,
  yearlyCents = PLANS.premium_yearly.amountCents,
): number {
  const twelveMonths = monthlyCents * 12;
  return twelveMonths > 0 ? Math.max(0, Math.round((1 - yearlyCents / twelveMonths) * 100)) : 0;
}

/** Amount after the student discount, in cents (rounded to the cent like Stripe). */
export const discountedCents = (amountCents: number) => Math.round((amountCents * (100 - STUDENT_DISCOUNT_PERCENT)) / 100);
