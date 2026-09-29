import { createHash } from "node:crypto";

import { unstable_cache } from "next/cache";

import { PLAN_KEYS, priceLookupKey, STRIPE_PRODUCT_ID } from "../model/plans";
import { DEFAULT_OFFERS, offersFrom } from "../model/offers";
import { getStripe } from "./stripe.server";

import type { Offers } from "../model/offers";

import { env } from "@/env";

/** Cache tag of the offers: the admin actions update it, so a new price or trial shows at once on the site. */
export const OFFERS_TAG = "billing-offers";

async function fetchOffers(): Promise<Offers> {
  const stripe = getStripe();
  if (!stripe) return DEFAULT_OFFERS;
  const [prices, products] = await Promise.all([
    stripe.prices.list({ lookup_keys: PLAN_KEYS.map(priceLookupKey), active: true, limit: 20 }),
    stripe.products.list({ ids: Object.values(STRIPE_PRODUCT_ID), limit: 10 }),
  ]);
  return offersFrom(prices.data, products.data);
}

/** One cache entry per Stripe key (test, live, another account), without the key itself in the cache key. */
const keyFingerprint = () => createHash("sha256").update(env.STRIPE_SECRET_KEY ?? "none").digest("hex").slice(0, 12);

/**
 * The current prices and trial lengths (cached 10 minutes, refreshed at once by the admin). The defaults of
 * model/plans.ts when Stripe cannot be read: the checkout then still charges the real Stripe price.
 */
export async function getOffers(): Promise<Offers> {
  try {
    return await unstable_cache(fetchOffers, ["billing-offers", keyFingerprint()], { tags: [OFFERS_TAG], revalidate: 600 })();
  } catch (error) {
    console.error("[billing] offers not read from Stripe", error);
    return DEFAULT_OFFERS;
  }
}
