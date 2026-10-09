import { planOfStoreProduct } from "./store";

import type { PlanKey } from "./plans";

/**
 * The offers of the store app as the SahaFit screen shows them, from RevenueCat's packages (the "current" offering set
 * in RevenueCat). Pure: only the fields read here are typed, so tests build packages by hand.
 */

interface Phase {
  billingPeriod?: { unit?: string; value?: number } | null;
}

export interface StorePackageLike {
  product: {
    identifier: string;
    price: number;
    priceString: string;
    /** Google Play: the free phase of the default offer (the free trial). */
    defaultOption?: { freePhase?: Phase | null } | null;
    /** App Store: the introductory offer (free when its price is 0). */
    introPrice?: { price: number; periodUnit: string; periodNumberOfUnits: number; cycles: number } | null;
  };
}

export interface StoreOffer<P extends StorePackageLike = StorePackageLike> {
  plan: PlanKey;
  /** The store's price, formatted in the phone's currency. */
  priceString: string;
  price: number;
  /** Free trial of the store offer, in days (0 without one). */
  trialDays: number;
  pkg: P;
}

export type StoreOffers<P extends StorePackageLike = StorePackageLike> = Partial<Record<PlanKey, StoreOffer<P>>>;

function days(unit: string | undefined, value: number | undefined): number {
  const count = typeof value === "number" && value > 0 ? value : 0;
  if (unit === "DAY") return count;
  if (unit === "WEEK") return count * 7;
  if (unit === "MONTH") return count * 30;
  if (unit === "YEAR") return count * 365;
  return 0;
}

export function storeTrialDays(product: StorePackageLike["product"]): number {
  const free = product.defaultOption?.freePhase?.billingPeriod;
  if (free) return days(free.unit, free.value);
  const intro = product.introPrice;
  if (intro && intro.price === 0) return days(intro.periodUnit, intro.periodNumberOfUnits * Math.max(1, intro.cycles));
  return 0;
}

/** One offer per SahaFit plan (the first package of a plan wins); products of other apps or plans are left out. */
export function storeOffersFrom<P extends StorePackageLike>(packages: readonly P[]): StoreOffers<P> {
  const offers: StoreOffers<P> = {};
  for (const pkg of packages) {
    const plan = planOfStoreProduct(pkg.product.identifier);
    if (!plan || offers[plan]) continue;
    offers[plan] = { plan, priceString: pkg.product.priceString, price: pkg.product.price, trialDays: storeTrialDays(pkg.product), pkg };
  }
  return offers;
}

/** RevenueCat's INTRO_ELIGIBILITY_STATUS_ELIGIBLE: the Apple Account can still get the product's introductory offer. */
const INTRO_ELIGIBLE = 2;

/** What RevenueCat's checkTrialOrIntroductoryPriceEligibility answers, by store product id. */
export type IntroEligibility = Readonly<Record<string, { status: number } | undefined>>;

/**
 * App Store offers with the free trial kept only where Apple says this Apple Account can still get it. Apple grants a
 * trial once per subscription group, and the product carries it whatever the account: an unknown, refused or missing
 * answer shows the regular price, so the screen never promises a trial the purchase would not give (guideline 3.1.2).
 * Google Play needs none of this: it only returns the offers the Google account is eligible for.
 */
export function withTrialEligibility<P extends StorePackageLike>(offers: StoreOffers<P>, eligibility: IntroEligibility): StoreOffers<P> {
  const checked: StoreOffers<P> = {};
  for (const offer of Object.values(offers)) {
    if (!offer) continue;
    const eligible = eligibility[offer.pkg.product.identifier]?.status === INTRO_ELIGIBLE;
    checked[offer.plan] = eligible ? offer : { ...offer, trialDays: 0 };
  }
  return checked;
}

/** The store products whose eligibility is worth asking for: the ones that carry a free trial. */
export const productsWithTrial = (offers: StoreOffers): string[] =>
  Object.values(offers).flatMap((offer) => (offer && offer.trialDays > 0 ? [offer.pkg.product.identifier] : []));

/** "-17 %" of the yearly Premium against twelve months, from the store prices (0 when unknown or not cheaper). */
export function storeYearlySavingPercent(offers: StoreOffers): number {
  const monthly = offers.premium_monthly?.price;
  const yearly = offers.premium_yearly?.price;
  if (!monthly || !yearly) return 0;
  const saving = Math.round((1 - yearly / (monthly * 12)) * 100);
  return saving > 0 ? saving : 0;
}
