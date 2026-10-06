/**
 * What a member may use, from their role, the premium access an administrator gave them and their Stripe subscriptions.
 * Pure: the server reads the rows (server/access.server.ts), this decides.
 *
 * - An administrator has everything (Premium, unlimited students).
 * - A premium access given by an administrator (isPremium, until premiumUntil or for life) unlocks Premium.
 * - A Stripe subscription counts while Stripe still expects it to be paid: trialing, active, and past_due (the few days
 *   Stripe retries a failed card, so that a bank hiccup does not lock a paying member out). Every coach plan includes
 *   Premium for the coach.
 * - A subscription bought in the store app (Google Play, App Store, through RevenueCat: model/store.ts) counts the same
 *   way; `provider` tells where it is managed.
 * - A coach plan offered by an administrator (model/coach-grant.ts) counts like a subscription to that plan, Premium
 *   included, when no subscription gives a better one.
 */
import { isCoachPlan, isPlanKey, PLANS } from "./plans";

import type { CoachPlanKey, PlanKey } from "./plans";

export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled" | "unpaid" | "incomplete" | "incomplete_expired" | "paused";

export interface SubscriptionState {
  plan: string;
  /** Where it was bought and is managed: Stripe (the website) or a store (the app). Stripe when not given. */
  provider?: "stripe" | "store";
  /** Store subscriptions: RevenueCat's store (play_store, app_store) and the store product (to change plan). */
  store?: string | null;
  productId?: string | null;
  status: string;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  trialEnd: Date | null;
}

export interface AccessInput {
  role: string | null | undefined;
  isPremium: boolean | null | undefined;
  premiumUntil: Date | null | undefined;
  subscriptions: readonly SubscriptionState[];
  /** Coach plan offered by an administrator (model/coach-grant.ts). */
  coachGrant?: CoachPlanKey | null;
  now: Date;
}

export type Tier = "free" | "premium" | CoachPlanKey;

export interface Access {
  tier: Tier;
  /** Premium features unlocked. */
  premium: boolean;
  source: "admin" | "grant" | "stripe" | "store" | null;
  /** The coach plan in force, null without one. */
  coachPlan: CoachPlanKey | null;
  /** Students the coach may follow: 0 without a coach plan, null = unlimited. */
  maxStudents: number | null;
  /** The subscription shown in "Mon abonnement" (the best one in force), null without one. */
  subscription: (SubscriptionState & { plan: PlanKey }) | null;
  /**
   * Premium rests only on the free trial of a subscription: no paying subscription in force, no premium access or coach
   * plan given by an administrator. The AI tools then get a smaller allowance (ai-credits/model/ai-plan.ts).
   */
  trialOnly: boolean;
}

export const LIVE_STATUSES: readonly string[] = ["trialing", "active", "past_due"];

const DAY_MS = 24 * 60 * 60 * 1000;
const INTERVAL_MS = { month: 31 * DAY_MS, year: 366 * DAY_MS } as const;

/**
 * Still a trial: the free trial itself, or the payment that should have followed it failing (past_due during Stripe's
 * or the store's retries). The period after the trial then ends about one interval after it: a later failure, after
 * paid periods, is a paying member's bank hiccup and keeps the paid allowance.
 */
export function isUnpaidTrial(subscription: SubscriptionState & { plan: PlanKey }): boolean {
  if (subscription.status === "trialing") return true;
  if (subscription.status !== "past_due" || !subscription.trialEnd || !subscription.currentPeriodEnd) return false;
  const afterTrial = subscription.currentPeriodEnd.getTime() - subscription.trialEnd.getTime();
  return afterTrial <= INTERVAL_MS[PLANS[subscription.plan].interval] + 3 * DAY_MS;
}

/** Plans from the most to the least generous: the one shown when a member somehow has two. */
const RANK: PlanKey[] = ["coach_elite", "coach_pro", "coach_starter", "premium_yearly", "premium_monthly"];

export const FREE_ACCESS: Access = {
  tier: "free",
  premium: false,
  source: null,
  coachPlan: null,
  maxStudents: 0,
  subscription: null,
  trialOnly: false,
};

export function resolveAccess({ role, isPremium, premiumUntil, subscriptions, coachGrant = null, now }: AccessInput): Access {
  const live = subscriptions
    .filter((subscription): subscription is SubscriptionState & { plan: PlanKey } => isPlanKey(subscription.plan))
    .filter((subscription) => LIVE_STATUSES.includes(subscription.status))
    .sort((a, b) => RANK.indexOf(a.plan) - RANK.indexOf(b.plan));
  const best = live[0] ?? null;
  const subscribedCoachPlan = best && isCoachPlan(best.plan) ? best.plan : null;
  const grantIsBetter =
    coachGrant !== null && (subscribedCoachPlan === null || RANK.indexOf(coachGrant) < RANK.indexOf(subscribedCoachPlan));
  const coachPlan = grantIsBetter ? coachGrant : subscribedCoachPlan;
  const granted = Boolean(isPremium) && (!premiumUntil || premiumUntil.getTime() > now.getTime());
  // Every subscription in force is a trial (or its first payment failed), and nothing else gives Premium: a cancelled
  // trial must cost little
  const trialOnly = live.length > 0 && live.every(isUnpaidTrial) && !granted && coachGrant === null;

  if (role === "admin") {
    return {
      tier: "coach_elite",
      premium: true,
      source: "admin",
      coachPlan: "coach_elite",
      maxStudents: null,
      subscription: best,
      trialOnly: false,
    };
  }
  if (best) {
    return {
      tier: coachPlan ?? "premium",
      premium: true,
      source: best.provider === "store" ? "store" : "stripe",
      coachPlan,
      maxStudents: coachPlan ? PLANS[coachPlan].maxStudents : 0,
      subscription: best,
      trialOnly,
    };
  }
  if (coachPlan) {
    return {
      tier: coachPlan,
      premium: true,
      source: "grant",
      coachPlan,
      maxStudents: PLANS[coachPlan].maxStudents,
      subscription: null,
      trialOnly: false,
    };
  }
  if (granted) return { ...FREE_ACCESS, tier: "premium", premium: true, source: "grant" };
  return FREE_ACCESS;
}

/** A coach on this access may take one more student when they follow `students` already. */
export function canAddStudent(access: Access, students: number): boolean {
  if (access.coachPlan === null) return false;
  return access.maxStudents === null || students < access.maxStudents;
}

/** The subscription is still billed but ends at the end of the period (cancelled in the portal). */
export const endsAtPeriodEnd = (subscription: SubscriptionState | null) => Boolean(subscription?.cancelAtPeriodEnd);
