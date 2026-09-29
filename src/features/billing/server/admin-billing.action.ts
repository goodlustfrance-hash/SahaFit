"use server";

import { z } from "zod";
import { revalidatePath, updateTag } from "next/cache";
import { UserRole } from "@prisma/client";

import { promoInputSchema } from "../model/promo";
import { PLAN_KEYS } from "../model/plans";
import { TRIAL_DAYS_MAX } from "../model/offers";
import { syncCustomer } from "./sync.server";
import { getStripe } from "./stripe.server";
import { describeStripeError } from "./stripe-error";
import { createPromotionCode, setPromotionCodeActive } from "./promo.server";
import { OFFERS_TAG } from "./offer.server";
import { changePlanPrice, setTrialDays, setupCatalog } from "./catalog.server";

import { prisma } from "@/shared/lib/prisma";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";
import { env } from "@/env";

const adminActionClient = authenticatedActionClient.use(async ({ next, ctx }) => {
  if (ctx.user.role !== UserRole.admin) throw new ActionError("Réservé aux administrateurs.");
  return next({ ctx });
});

const requireStripe = () => {
  const stripe = getStripe();
  if (!stripe) throw new ActionError("STRIPE_SECRET_KEY n'est pas configurée sur Vercel.");
  return stripe;
};

/** Runs a Stripe step; a Stripe failure reaches the admin with its reason (the generic server error would hide it). */
async function withStripeReason<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const reason = describeStripeError(error);
    if (!reason) throw error;
    console.error("Stripe admin action failed:", error);
    throw new ActionError(reason);
  }
}

const appUrl = () => env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");

/** The site shows the new offers at once: the cached prices and trials, the subscriptions page, this page. */
function offersChanged() {
  updateTag(OFFERS_TAG);
  revalidatePath("/[locale]/abonnement", "page");
  revalidatePath("/[locale]/admin/billing", "page");
}

/** Creates or updates the Stripe products, prices, student coupon and customer portal from billing/model/plans.ts. */
export const setupStripeCatalogAction = adminActionClient.action(async () => {
  const stripe = requireStripe();
  const report = await withStripeReason(() => setupCatalog(stripe, appUrl()));
  offersChanged();
  const created = [
    ...report.products.filter((product) => product.created).map((product) => `produit ${product.key}`),
    ...report.prices.filter((price) => price.created).map((price) => `prix ${price.plan}`),
    ...(report.coupon.created ? ["coupon élèves"] : []),
    ...(report.portal.created ? ["portail client"] : []),
  ];
  return { created, portal: report.portal.id };
});

/**
 * Copies again every subscription of the customers SahaFit knows (after a missed webhook, for example). Customers the
 * current key does not know (test purchases, after the switch to live payments) are forgotten with their subscriptions.
 */
export const resyncSubscriptionsAction = adminActionClient.action(async () => {
  const stripe = requireStripe();
  const customers = await prisma.user.findMany({ where: { stripeCustomerId: { not: null } }, select: { stripeCustomerId: true } });
  let subscriptions = 0;
  let forgotten = 0;
  for (const { stripeCustomerId } of customers) {
    if (!stripeCustomerId) continue;
    const result = await withStripeReason(() => syncCustomer(stripe, stripeCustomerId));
    subscriptions += result.saved.length;
    if (result.forgotten) forgotten += 1;
  }
  revalidatePath("/[locale]/admin/billing", "page");
  return { customers: customers.length - forgotten, subscriptions, forgotten };
});

/** The new price of a plan (taxes included): new subscribers pay it at once, current ones keep theirs. */
export const updatePlanPriceAction = adminActionClient
  .schema(z.object({ plan: z.enum(PLAN_KEYS), amountCents: z.number().int().min(50).max(99999) }))
  .action(async ({ parsedInput: { plan, amountCents } }) => {
    const stripe = requireStripe();
    const changed = await withStripeReason(() => changePlanPrice(stripe, appUrl(), plan, amountCents));
    offersChanged();
    return { changed };
  });

/** The free trial of the Premium plans or of the coach plans: 0 (none) to 7 days, 1 day = 24 hours. */
export const updateTrialDaysAction = adminActionClient
  .schema(z.object({ audience: z.enum(["athlete", "coach"]), days: z.number().int().min(0).max(TRIAL_DAYS_MAX) }))
  .action(async ({ parsedInput: { audience, days } }) => {
    const stripe = requireStripe();
    await withStripeReason(() => setTrialDays(stripe, audience, days));
    offersChanged();
    return { days };
  });

/** A promo code the members type in the payment page. */
export const createPromoCodeAction = adminActionClient.schema(promoInputSchema).action(async ({ parsedInput }) => {
  const stripe = requireStripe();
  try {
    const code = await createPromotionCode(stripe, parsedInput);
    revalidatePath("/[locale]/admin/billing", "page");
    return { code };
  } catch (error) {
    if (/already exists/i.test((error as { message?: string }).message ?? "")) {
      throw new ActionError(`Le code ${parsedInput.code} existe déjà : choisis-en un autre.`);
    }
    const reason = describeStripeError(error);
    if (!reason) throw error;
    console.error("Stripe promo code failed:", error);
    throw new ActionError(reason);
  }
});

/** Turns a promo code off (or on again): an inactive code is refused at the payment. */
export const setPromoCodeActiveAction = adminActionClient
  .schema(z.object({ id: z.string().startsWith("promo_"), active: z.boolean() }))
  .action(async ({ parsedInput: { id, active } }) => {
    const stripe = requireStripe();
    await withStripeReason(() => setPromotionCodeActive(stripe, id, active));
    revalidatePath("/[locale]/admin/billing", "page");
    return { active };
  });
