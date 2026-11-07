import { headers } from "next/headers";
import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { prisma } from "@/shared/lib/prisma";
import { pageMetadata } from "@/shared/lib/page-metadata";
import { isGalaxyStoreApp, storeBillingPlatformFromUserAgent } from "@/shared/lib/native/store-app";
import { CountUsageOnMount } from "@/features/usage/ui/count-usage-on-mount";
import { offersViewLabel } from "@/features/usage/model/usage-events";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { countStudents } from "@/features/coach/model/coach-seats";
import { SubscriptionScreen } from "@/features/billing/ui/subscription-screen";
import { getStripe } from "@/features/billing/server/stripe.server";
import { storeApiKey } from "@/features/billing/server/store.server";
import { getOffers } from "@/features/billing/server/offer.server";
import { syncSubscriptionAndConfirm } from "@/features/billing/server/confirmation.server";
import { hasStudentDiscount } from "@/features/billing/server/billing.server";
import { getAccess } from "@/features/billing/server/access.server";
import { isPlanKey, PLANS } from "@/features/billing/model/plans";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ checkout?: string; session_id?: string; tab?: string; plan?: string; from?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  return pageMetadata({ locale, path: "/abonnement", title: t("billing.meta_title"), description: t("billing.meta_description") });
}

/**
 * Back from Stripe Checkout: the subscription is copied at once from the session (the webhook may come a few seconds
 * later), after checking that the session belongs to the member. "pending" when it cannot be read yet.
 */
async function checkoutReturn(userId: string, sessionId: string): Promise<"success" | "pending"> {
  const stripe = getStripe();
  if (!stripe) return "pending";
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const subscription = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
    if (session.client_reference_id !== userId || !subscription) return "pending";
    await syncSubscriptionAndConfirm(stripe, subscription);
    return "success";
  } catch (error) {
    console.error("[billing] checkout return", error);
    return "pending";
  }
}

/**
 * Offers (athlete and coach), the member's subscription, and the return from the payment. In the iPhone app (its user
 * agent), the offers are the App Store's and nothing leads to Stripe; the Android app pays with Stripe like the website.
 * The Galaxy Store build of the Android app also names no store for a subscription bought in one (Samsung rule 1.3.7).
 */
export default async function SubscriptionPage({ searchParams }: PageProps) {
  const query = await searchParams;
  const user = await serverAuth();
  const userAgent = (await headers()).get("user-agent");
  const storeApp = storeBillingPlatformFromUserAgent(userAgent);

  let checkout: "success" | "pending" | "cancel" | null = null;
  if (query.checkout === "cancel") checkout = "cancel";
  else if (query.checkout === "success" && user && query.session_id) checkout = await checkoutReturn(user.id, query.session_id);

  const [access, record, discount, offers] = await Promise.all([
    getAccess(user?.id),
    user
      ? prisma.user.findUnique({
          where: { id: user.id },
          select: { premiumUntil: true, onboardingPreferences: true, stripeSubscriptions: { select: { id: true }, take: 1 } },
        })
      : Promise.resolve(null),
    user ? hasStudentDiscount(user.id) : Promise.resolve(false),
    getOffers(),
  ]);
  const students = user && access.coachPlan ? await countStudents(user.id) : null;
  const isCoach = parseFitnessProfile(record?.onboardingPreferences).accountType === "coach";
  const wanted = isPlanKey(query.plan) ? PLANS[query.plan] : null;
  const initialTab = query.tab === "coach" || wanted?.audience === "coach" || (query.tab !== "athlete" && isCoach) ? "coach" : "athlete";
  const offersLabel = offersViewLabel(query);
  const subscription = access.subscription
    ? {
        plan: access.subscription.plan,
        status: access.subscription.status,
        currentPeriodEnd: access.subscription.currentPeriodEnd?.toISOString() ?? null,
        cancelAtPeriodEnd: access.subscription.cancelAtPeriodEnd,
        trialEnd: access.subscription.trialEnd?.toISOString() ?? null,
        provider: access.subscription.provider ?? ("stripe" as const),
        store: access.subscription.store ?? null,
      }
    : null;

  return (
    <>
      {/* Anonymous count of the offers page by the lock it was opened from (?from=), on the website only; a return from
          Stripe Checkout or from the billing portal is not a new view */}
      {offersLabel !== null && <CountUsageOnMount event="offers" label={offersLabel} />}
      <SubscriptionScreen
        checkout={checkout}
        hideStoreNames={isGalaxyStoreApp(userAgent)}
        initialInterval={wanted?.interval === "month" ? "month" : "year"}
        initialTab={initialTab}
        maxStudents={access.maxStudents}
        offers={offers}
        payments={getStripe() !== null}
        premiumUntil={record?.premiumUntil?.toISOString() ?? null}
        signedIn={Boolean(user)}
        source={access.source}
        store={storeApp ? { platform: storeApp, apiKey: storeApiKey(storeApp), userId: user?.id ?? null } : null}
        studentDiscount={discount}
        students={students}
        subscription={subscription}
        tier={access.tier}
        trialEligible={!record || record.stripeSubscriptions.length === 0}
      />
    </>
  );
}
