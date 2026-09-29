import { COACH_PLAN_ORDER, CURRENCY, PLAN_KEYS, PLANS, priceLookupKey, STRIPE_PRODUCT_ID, STUDENT_COUPON_ID, STUDENT_DISCOUNT_PERCENT } from "../model/plans";
import { TRIAL_AUDIENCE_PRODUCTS, TRIAL_METADATA_KEY } from "../model/offers";
import { isStripeMissing } from "./stripe-error";

import type Stripe from "stripe";
import type { PlanKey, ProductKey } from "../model/plans";
import type { TrialAudience } from "../model/offers";

/**
 * The Stripe catalogue of SahaFit, created from model/plans.ts by the admin "Paiements" page. Every step finds what
 * exists first (fixed product ids, price lookup keys, coupon id, portal metadata), so it can run again at any time: it
 * only creates what is missing, and keeps the prices and trials the admin set.
 */

const PRODUCT_NAMES: Record<ProductKey, { name: string; description: string }> = {
  premium: { name: "SahaFit Premium", description: "Tout SahaFit : programmes et vidéos de tous niveaux, course GPS, rounds guidés, outils IA." },
  coach_starter: { name: "SahaFit Coach Starter", description: "Espace coach jusqu'à 5 élèves, Premium inclus." },
  coach_pro: { name: "SahaFit Coach Pro", description: "Espace coach jusqu'à 30 élèves, -20 % sur Premium pour les élèves, Premium inclus." },
  coach_elite: { name: "SahaFit Coach Elite", description: "Espace coach sans limite d'élèves, -20 % sur Premium pour les élèves, Premium inclus." },
};

const PORTAL_METADATA_KEY = "sahafit_portal";
/**
 * What the bank statement shows for a SahaFit subscription payment, whatever the public name of the Stripe account (one
 * Software4u LLC account can sell several apps).
 */
export const STATEMENT_DESCRIPTOR = "SAHAFIT";

export interface CatalogReport {
  products: Array<{ key: ProductKey; id: string; created: boolean }>;
  prices: Array<{ plan: PlanKey; id: string; created: boolean }>;
  coupon: { id: string; created: boolean };
  portal: { id: string; created: boolean };
}

async function ensureProduct(stripe: Stripe, key: ProductKey): Promise<{ id: string; created: boolean }> {
  const id = STRIPE_PRODUCT_ID[key];
  try {
    const product = await stripe.products.retrieve(id);
    const wanted = PRODUCT_NAMES[key];
    if (
      !product.active ||
      product.name !== wanted.name ||
      product.description !== wanted.description ||
      product.statement_descriptor !== STATEMENT_DESCRIPTOR
    ) {
      await stripe.products.update(id, { active: true, ...wanted, statement_descriptor: STATEMENT_DESCRIPTOR });
    }
    return { id, created: false };
  } catch (error) {
    if (!isStripeMissing(error)) throw error;
    await stripe.products.create({
      id,
      ...PRODUCT_NAMES[key],
      statement_descriptor: STATEMENT_DESCRIPTOR,
      metadata: { sahafit_product: key },
    });
    return { id, created: true };
  }
}

/** The active price of a plan, from its lookup key; null when the setup has not created it yet. */
export async function findPrice(stripe: Stripe, plan: PlanKey): Promise<Stripe.Price | null> {
  const { data } = await stripe.prices.list({ lookup_keys: [priceLookupKey(plan)], active: true, limit: 1 });
  return data[0] ?? null;
}

/** A new price for a plan; it takes the lookup key over: new subscribers pay it, current ones keep their price. */
function createPrice(stripe: Stripe, plan: PlanKey, amountCents: number) {
  const wanted = PLANS[plan];
  return stripe.prices.create({
    product: STRIPE_PRODUCT_ID[wanted.product],
    currency: CURRENCY,
    unit_amount: amountCents,
    recurring: { interval: wanted.interval },
    tax_behavior: "inclusive",
    lookup_key: priceLookupKey(plan),
    transfer_lookup_key: true,
    metadata: { sahafit_plan: plan },
  });
}

/**
 * The price of a plan, created at the default amount when missing. An existing price keeps its amount (the admin may
 * have changed it): only a wrong currency, interval or product makes a new one.
 */
async function ensurePrice(stripe: Stripe, plan: PlanKey): Promise<{ id: string; created: boolean }> {
  const wanted = PLANS[plan];
  const existing = await findPrice(stripe, plan);
  const fits =
    existing &&
    existing.currency === CURRENCY &&
    existing.recurring?.interval === wanted.interval &&
    existing.product === STRIPE_PRODUCT_ID[wanted.product];
  if (existing && fits) return { id: existing.id, created: false };
  const price = await createPrice(stripe, plan, existing?.unit_amount ?? wanted.amountCents);
  return { id: price.id, created: true };
}

async function ensureCoupon(stripe: Stripe): Promise<{ id: string; created: boolean }> {
  try {
    await stripe.coupons.retrieve(STUDENT_COUPON_ID);
    return { id: STUDENT_COUPON_ID, created: false };
  } catch (error) {
    if (!isStripeMissing(error)) throw error;
    await stripe.coupons.create({
      id: STUDENT_COUPON_ID,
      name: `Élève d'un coach SahaFit -${STUDENT_DISCOUNT_PERCENT} %`,
      percent_off: STUDENT_DISCOUNT_PERCENT,
      duration: "forever",
      applies_to: { products: [STRIPE_PRODUCT_ID.premium] },
    });
    return { id: STUDENT_COUPON_ID, created: true };
  }
}

/** The customer portal configuration of SahaFit (null when the setup has not created it yet). */
export async function findPortalConfiguration(stripe: Stripe): Promise<string | null> {
  const { data } = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  return data.find((configuration) => configuration.metadata?.[PORTAL_METADATA_KEY] === "1")?.id ?? null;
}

async function ensurePortal(stripe: Stripe, appUrl: string, prices: Record<PlanKey, string>): Promise<{ id: string; created: boolean }> {
  const config = {
    business_profile: {
      headline: "SahaFit : gère ton abonnement, tes factures et ta carte.",
      privacy_policy_url: `${appUrl}/fr/legal/privacy`,
      terms_of_service_url: `${appUrl}/fr/legal/terms`,
    },
    default_return_url: `${appUrl}/fr/abonnement`,
    features: {
      customer_update: { enabled: true, allowed_updates: ["email", "address", "tax_id"] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      // Cancelled at the end of the paid period: the member keeps what they paid for
      subscription_cancel: {
        enabled: true,
        mode: "at_period_end",
        cancellation_reason: { enabled: true, options: ["too_expensive", "missing_features", "switched_service", "unused", "other"] },
      },
      // Monthly ↔ yearly Premium, Premium → coach, and between coach plans
      subscription_update: {
        enabled: true,
        default_allowed_updates: ["price"],
        proration_behavior: "create_prorations",
        products: [
          { product: STRIPE_PRODUCT_ID.premium, prices: [prices.premium_monthly, prices.premium_yearly] },
          ...COACH_PLAN_ORDER.map((plan) => ({ product: STRIPE_PRODUCT_ID[plan], prices: [prices[plan]] })),
        ],
      },
    },
  } satisfies Stripe.BillingPortal.ConfigurationCreateParams;

  const existing = await findPortalConfiguration(stripe);
  if (existing) {
    await stripe.billingPortal.configurations.update(existing, config);
    return { id: existing, created: false };
  }
  const created = await stripe.billingPortal.configurations.create({ ...config, metadata: { [PORTAL_METADATA_KEY]: "1" } });
  return { id: created.id, created: true };
}

/** The portal offers the current price of every plan (after a price change, for example). */
async function refreshPortal(stripe: Stripe, appUrl: string) {
  const prices = {} as Record<PlanKey, string>;
  for (const plan of PLAN_KEYS) {
    const price = await findPrice(stripe, plan);
    if (!price) return;
    prices[plan] = price.id;
  }
  await ensurePortal(stripe, appUrl, prices);
}

/**
 * Admin: the new price of a plan, in cents. New subscribers pay it at once; current subscribers keep their price (the
 * old one is archived: Stripe goes on billing it to them). Returns false when the price was already this one.
 */
export async function changePlanPrice(stripe: Stripe, appUrl: string, plan: PlanKey, amountCents: number): Promise<boolean> {
  const previous = await findPrice(stripe, plan);
  if (previous?.unit_amount === amountCents) return false;
  await createPrice(stripe, plan, amountCents);
  await refreshPortal(stripe, appUrl);
  if (previous) await stripe.prices.update(previous.id, { active: false });
  return true;
}

/** Admin: the free trial of the Premium plans or of the coach plans, in days (0 = none, 1 = 24 hours). */
export async function setTrialDays(stripe: Stripe, audience: TrialAudience, days: number) {
  for (const product of TRIAL_AUDIENCE_PRODUCTS[audience]) {
    await ensureProduct(stripe, product);
    await stripe.products.update(STRIPE_PRODUCT_ID[product], { metadata: { [TRIAL_METADATA_KEY]: String(days) } });
  }
}

export async function setupCatalog(stripe: Stripe, appUrl: string): Promise<CatalogReport> {
  const productKeys = [...new Set(PLAN_KEYS.map((plan) => PLANS[plan].product))];
  const products: CatalogReport["products"] = [];
  for (const key of productKeys) products.push({ key, ...(await ensureProduct(stripe, key)) });
  const prices: CatalogReport["prices"] = [];
  for (const plan of PLAN_KEYS) prices.push({ plan, ...(await ensurePrice(stripe, plan)) });
  const coupon = await ensureCoupon(stripe);
  const priceIds = Object.fromEntries(prices.map((price) => [price.plan, price.id])) as Record<PlanKey, string>;
  const portal = await ensurePortal(stripe, appUrl, priceIds);
  return { products, prices, coupon, portal };
}
