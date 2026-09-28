"use server";

import { revalidatePath } from "next/cache";
import { UserRole } from "@prisma/client";

import { syncCustomer } from "./sync.server";
import { getStripe } from "./stripe.server";
import { setupCatalog } from "./catalog.server";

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

/** Creates or updates the Stripe products, prices, student coupon and customer portal from billing/model/plans.ts. */
export const setupStripeCatalogAction = adminActionClient.action(async () => {
  const report = await setupCatalog(requireStripe(), env.NEXT_PUBLIC_APP_URL.replace(/\/$/, ""));
  revalidatePath("/[locale]/admin/billing", "page");
  const created = [
    ...report.products.filter((product) => product.created).map((product) => `produit ${product.key}`),
    ...report.prices.filter((price) => price.created).map((price) => `prix ${price.plan}`),
    ...(report.coupon.created ? ["coupon élèves"] : []),
    ...(report.portal.created ? ["portail client"] : []),
  ];
  return { created, portal: report.portal.id };
});

/** Copies again every subscription of the customers SahaFit knows (after a missed webhook, for example). */
export const resyncSubscriptionsAction = adminActionClient.action(async () => {
  const stripe = requireStripe();
  const customers = await prisma.user.findMany({ where: { stripeCustomerId: { not: null } }, select: { stripeCustomerId: true } });
  let subscriptions = 0;
  for (const { stripeCustomerId } of customers) {
    if (stripeCustomerId) subscriptions += (await syncCustomer(stripe, stripeCustomerId)).length;
  }
  revalidatePath("/[locale]/admin/billing", "page");
  return { customers: customers.length, subscriptions };
});
