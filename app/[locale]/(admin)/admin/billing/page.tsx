import { redirect } from "next/navigation";
import { CheckCircle2, CircleAlert, CreditCard } from "lucide-react";
import { UserRole } from "@prisma/client";

import type Stripe from "stripe";
import type { PromoView } from "@/features/billing/server/promo.server";
import type { PaidPrice } from "@/features/billing/model/revenue";

import { prisma } from "@/shared/lib/prisma";
import { AdminPromoCodes } from "@/features/billing/ui/admin-promo-codes";
import { AdminOffers } from "@/features/billing/ui/admin-offers";
import { AdminBillingActions } from "@/features/billing/ui/admin-billing-actions";
import { getStripe } from "@/features/billing/server/stripe.server";
import { STRIPE_KEY_PERMISSIONS } from "@/features/billing/server/stripe-error";
import { listPromotionCodes } from "@/features/billing/server/promo.server";
import { getOffers } from "@/features/billing/server/offer.server";
import { findPortalConfiguration } from "@/features/billing/server/catalog.server";
import { monthlyRevenueCents } from "@/features/billing/model/revenue";
import { isPlanKey, PLAN_KEYS, priceLookupKey } from "@/features/billing/model/plans";
import { LIVE_STATUSES } from "@/features/billing/model/access";
import { env } from "@/env";
import { serverRequiredUser } from "@/entities/user/model/get-server-session-user";

export const dynamic = "force-dynamic";

/** Variable names and paths, readable in both themes. */
const CODE = "rounded bg-slate-100 px-1 font-mono text-[0.85em] text-amber-800 dark:bg-white/10 dark:text-amber-300";

const euros = (cents: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);
const day = (date: Date | null) => (date ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" }).format(date) : "—");

const PLAN_LABELS: Record<string, string> = {
  premium_monthly: "Premium mensuel",
  premium_yearly: "Premium annuel",
  coach_starter: "Coach Starter",
  coach_pro: "Coach Pro",
  coach_elite: "Coach Elite",
};

/** State of the Stripe catalogue: prices found for each plan, portal configured. Null when Stripe is not reachable. */
async function catalogState() {
  const stripe = getStripe();
  if (!stripe) return null;
  try {
    const { data } = await stripe.prices.list({ lookup_keys: PLAN_KEYS.map(priceLookupKey), active: true, limit: 20 });
    const found = new Set(data.map((price) => price.lookup_key));
    return {
      // A secret key (sk_) or a restricted key (rk_), live or test
      mode: /^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY ?? "") ? ("live" as const) : ("test" as const),
      prices: PLAN_KEYS.map((plan) => ({ plan, ok: found.has(priceLookupKey(plan)) })),
      portal: Boolean(await findPortalConfiguration(stripe)),
      error: null,
    };
  } catch (error) {
    return { mode: null, prices: [], portal: false, error: error instanceof Error ? error.message : "Stripe injoignable" };
  }
}

/** The price each subscriber pays (a subscriber keeps an older price), for the revenue. */
async function paidPrices(stripe: Stripe | null, priceIds: string[]): Promise<Map<string, PaidPrice>> {
  const prices = new Map<string, PaidPrice>();
  if (!stripe) return prices;
  await Promise.all(
    [...new Set(priceIds)].map(async (id) => {
      const price = await stripe.prices.retrieve(id).catch(() => null);
      if (price?.unit_amount != null) prices.set(id, { amountCents: price.unit_amount, interval: price.recurring?.interval === "year" ? "year" : "month" });
    }),
  );
  return prices;
}

async function promoCodes(stripe: Stripe | null): Promise<PromoView[]> {
  if (!stripe) return [];
  return listPromotionCodes(stripe).catch((error) => {
    console.error("[billing] promo codes not read", error);
    return [];
  });
}

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  const Icon = ok ? CheckCircle2 : CircleAlert;
  return (
    <li className="flex items-start gap-2 text-sm">
      <Icon aria-hidden className={ok ? "mt-0.5 h-4 w-4 flex-none text-emerald-500" : "mt-0.5 h-4 w-4 flex-none text-amber-500"} />
      <span>{children}</span>
    </li>
  );
}

/** Admin "Paiements": Stripe set-up checklist, catalogue creation, subscribers and monthly revenue. */
export default async function AdminBillingPage() {
  const admin = await serverRequiredUser();
  if (admin.role !== UserRole.admin) redirect("/");

  const stripe = getStripe();
  const [catalog, subscriptions, live, offers, codes] = await Promise.all([
    catalogState(),
    prisma.stripeSubscription.findMany({
      orderBy: { updatedAt: "desc" },
      take: 100,
      select: {
        id: true,
        plan: true,
        status: true,
        currentPeriodEnd: true,
        cancelAtPeriodEnd: true,
        trialEnd: true,
        discountPercent: true,
        priceId: true,
        user: { select: { email: true, name: true } },
      },
    }),
    // The figures count every subscription in force, not only the 100 last ones of the table
    prisma.stripeSubscription.findMany({
      where: { status: { in: [...LIVE_STATUSES] } },
      select: { plan: true, status: true, discountPercent: true, priceId: true },
    }),
    getOffers(),
    promoCodes(stripe),
  ]);
  const byPlan = PLAN_KEYS.map((plan) => ({ plan, count: live.filter((subscription) => subscription.plan === plan).length }));
  const prices = await paidPrices(stripe, [...new Set([...subscriptions, ...live].map((subscription) => subscription.priceId))]);
  const revenue = monthlyRevenueCents(live, prices);
  const appUrl = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight sm:text-3xl">
          <CreditCard aria-hidden className="h-7 w-7 text-amber-500" />
          Paiements
        </h1>
        <p className="text-sm text-base-content/70">Abonnements Premium et coach, et packs de crédits IA, encaissés par Stripe.</p>
      </div>

      <section className="rounded-3xl border border-base-300 bg-base-100 p-4 sm:p-5">
        <h2 className="mb-3 text-lg font-black">Configuration</h2>
        <ul className="space-y-2">
          <Check ok={Boolean(env.STRIPE_SECRET_KEY)}>
            Clé secrète <code className={CODE}>STRIPE_SECRET_KEY</code> sur Vercel
            {catalog?.mode && <span className="ms-1 font-semibold">({catalog.mode === "live" ? "mode réel" : "mode test"})</span>}
            <span className="block text-base-content/70">Clé restreinte : « Écriture » sur {STRIPE_KEY_PERMISSIONS.join(", ")}.</span>
          </Check>
          <Check ok={Boolean(env.STRIPE_WEBHOOK_SECRET)}>
            Webhook <code className={CODE}>{appUrl}/api/stripe/webhook</code> et son secret <code className={CODE}>STRIPE_WEBHOOK_SECRET</code>
            <span className="block text-base-content/70">
              Événements : <code className={CODE}>checkout.session.completed</code>,{" "}
              <code className={CODE}>checkout.session.async_payment_succeeded</code> (crédits IA) et{" "}
              <code className={CODE}>customer.subscription.*</code>.
            </span>
          </Check>
          <Check ok={Boolean(catalog && catalog.prices.length > 0 && catalog.prices.every((price) => price.ok))}>
            Produits et prix Stripe créés
            {catalog && catalog.prices.some((price) => !price.ok) && (
              <span className="ms-1 text-base-content/70">
                (manquants : {catalog.prices.filter((price) => !price.ok).map((price) => PLAN_LABELS[price.plan]).join(", ")})
              </span>
            )}
          </Check>
          <Check ok={Boolean(catalog?.portal)}>Portail client (changer de formule, factures, résilier)</Check>
          <Check ok={env.STRIPE_AUTOMATIC_TAX}>
            TVA calculée par Stripe Tax (<code className={CODE}>STRIPE_AUTOMATIC_TAX=true</code>, après activation de Stripe Tax)
          </Check>
        </ul>
        {catalog?.error && <p className="mt-3 text-sm font-semibold text-red-600 dark:text-red-400">Stripe : {catalog.error}</p>}
        <div className="mt-4">
          <AdminBillingActions disabled={!env.STRIPE_SECRET_KEY} />
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-3xl border border-base-300 bg-base-100 p-4">
          <p className="text-xs font-bold uppercase text-base-content/60">Revenu mensuel (hors essais)</p>
          <p className="mt-1 text-2xl font-black">{euros(revenue)}</p>
        </div>
        <div className="rounded-3xl border border-base-300 bg-base-100 p-4 sm:col-span-2">
          <p className="text-xs font-bold uppercase text-base-content/60">Abonnés en cours</p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {byPlan.map(({ plan, count }) => (
              <span key={plan}>
                {PLAN_LABELS[plan]} : <strong>{count}</strong>
              </span>
            ))}
          </p>
        </div>
      </section>

      <section className="rounded-3xl border border-base-300 bg-base-100 p-4 sm:p-5">
        <h2 className="mb-3 text-lg font-black">Derniers abonnements</h2>
        {subscriptions.length === 0 ? (
          <p className="text-sm text-base-content/70">Aucun abonnement pour l&apos;instant.</p>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-start text-xs uppercase text-base-content/60">
                <tr>
                  <th className="py-2 text-start">Membre</th>
                  <th className="py-2 text-start">Formule</th>
                  <th className="py-2 text-start">Statut</th>
                  <th className="py-2 text-start">Échéance</th>
                  <th className="py-2 text-start">Prix / mois</th>
                </tr>
              </thead>
              <tbody>
                {subscriptions.map((subscription) => (
                  <tr className="border-t border-base-300" key={subscription.id}>
                    <td className="py-2">{subscription.user.name || subscription.user.email}</td>
                    <td className="py-2">{PLAN_LABELS[subscription.plan] ?? subscription.plan}</td>
                    <td className="py-2">
                      {subscription.status}
                      {subscription.cancelAtPeriodEnd && " · résilié"}
                      {subscription.discountPercent ? ` · -${subscription.discountPercent} %` : ""}
                    </td>
                    <td className="py-2">{day(subscription.status === "trialing" ? subscription.trialEnd : subscription.currentPeriodEnd)}</td>
                    <td className="py-2">{isPlanKey(subscription.plan) ? euros(monthlyRevenueCents([{ ...subscription, status: "active" }], prices)) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AdminOffers disabled={!stripe || !catalog?.mode} offers={offers} />

      <AdminPromoCodes codes={codes} disabled={!stripe || !catalog?.mode} />
    </div>
  );
}
