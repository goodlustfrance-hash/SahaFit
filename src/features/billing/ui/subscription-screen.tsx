"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, CheckCircle2, Crown, LoaderCircle, RotateCcw, ShieldCheck, Sparkles, Users, X } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { storeYearlySavingPercent } from "../model/store-offers";
import { boughtOutsideApp } from "../model/store";
import { COACH_PLAN_ORDER, discountedCents, monthlyEquivalentCents, PLANS, STUDENT_DISCOUNT_PERCENT, yearlySavingPercent } from "../model/plans";
import { useStripePage } from "./use-stripe-page";
import { storeName, useStorePurchases } from "./use-store-purchases";
import { useResetAccess, useResetAccessOnMount } from "./use-access";

import type { CoachPlanKey, PlanKey } from "../model/plans";
import type { Offers, PlanOffer } from "../model/offers";
import type { Tier } from "../model/access";
import type { StoreContext } from "./use-store-purchases";

import { cn } from "@/shared/lib/utils";
import { useNativePlatform } from "@/shared/lib/native/use-native-app";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export interface SubscriptionView {
  plan: string;
  status: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  trialEnd: string | null;
  /** Bought on the website (Stripe) or in the store app. */
  provider: "stripe" | "store";
  /** Store subscriptions: the store (app_store, or play_store bought before the Android app left Google Play). */
  store: string | null;
}

export interface SubscriptionScreenProps {
  signedIn: boolean;
  tier: Tier;
  source: "admin" | "grant" | "stripe" | "store" | null;
  premiumUntil: string | null;
  subscription: SubscriptionView | null;
  /** The member never had a subscription: the free trial applies. */
  trialEligible: boolean;
  /** STRIPE_SECRET_KEY is set: the offers can be bought. */
  payments: boolean;
  studentDiscount: boolean;
  students: number | null;
  maxStudents: number | null;
  checkout: "success" | "pending" | "cancel" | null;
  initialTab: "athlete" | "coach";
  initialInterval: "month" | "year";
  /** Current prices and trial lengths, from Stripe (set on the admin "Paiements" page). */
  offers: Offers;
  /**
   * The page runs in the iPhone app: the offers are the App Store's (through RevenueCat) and nothing leads to Stripe.
   * Null on the website and in the Android app, which pays with Stripe too (in a browser tab, use-stripe-page.ts).
   */
  store: StoreContext | null;
  /**
   * The page runs in the Galaxy Store build of the Android app (isGalaxyStoreApp on the server), which names no other
   * store (Samsung rule 1.3.7): a subscription bought in the App Store or on Google Play is managed "where it was
   * bought", as in the iPhone app for one bought elsewhere.
   */
  hideStoreNames: boolean;
}

type Busy = { kind: "checkout"; plan: PlanKey } | { kind: "portal" } | { kind: "store"; plan: PlanKey } | { kind: "restore" } | null;

const LIVE = ["trialing", "active", "past_due"];

/** "7 jours gratuits", or "24 h gratuites" for a one-day trial; the button wording with `cta`. */
function useTrialLabel() {
  const t = useI18n();
  return (days: number, cta = false) =>
    days === 1 ? t(cta ? "billing.cta_trial_24h" : "billing.trial_24h") : t(cta ? "billing.cta_trial" : "billing.trial", { days });
}

/** The offers (athlete and coach), the member's subscription, and the way to Stripe Checkout or the customer portal. */
export function SubscriptionScreen(props: SubscriptionScreenProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [tab, setTab] = useState(props.initialTab);
  const [interval, setBillingInterval] = useState(props.initialInterval);
  const [confirming, setConfirming] = useState<PlanKey | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const trialLabel = useTrialLabel();
  useResetAccessOnMount(props.checkout === "success" || props.checkout === "pending");
  const router = useRouter();
  const resetAccess = useResetAccess();
  const stripePage = useStripePage("access");
  const storeApp = useStorePurchases(props.store);
  const inStore = props.store !== null;
  const store = props.store ? storeName(props.store.platform) : "";
  const [storeNotice, setStoreNotice] = useState<string | null>(null);

  const money = useMemo(() => new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }), [locale]);
  const euros = (cents: number) => money.format(cents / 100);
  const dateText = (iso: string | null) => (iso ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(iso)) : "");
  // A trial can last 24 hours: its end shows the time too
  const dateTimeText = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(new Date(iso));
  /** A plan with its current price and trial. */
  const offerOf = (plan: PlanKey) => ({ ...PLANS[plan], ...props.offers[plan] });
  /** Free trial of the plan for this member: the App Store's offer in the iPhone app, the admin's setting elsewhere. */
  const trialDaysOf = (plan: PlanKey) => {
    if (inStore) return storeApp.offers[plan]?.trialDays ?? 0;
    return props.trialEligible ? props.offers[plan].trialDays : 0;
  };
  const hasTrial = (plan: PlanKey) => trialDaysOf(plan) > 0;
  const periodOf = (plan: PlanKey) => (PLANS[plan].interval === "year" ? t("billing.per_year") : t("billing.per_month"));
  /** Where a store subscription is managed, from its store (the app's store when unknown). */
  const storeOf = (subscription: SubscriptionView) =>
    subscription.store === "app_store" ? "App Store" : subscription.store === "play_store" ? "Google Play" : store || "Google Play";
  /**
   * A subscription neither changed, named nor linked here: in the iPhone app one of the website or of Google Play, in
   * the Galaxy Store build any store subscription.
   */
  const outsideApp = (subscription: SubscriptionView) =>
    boughtOutsideApp(subscription, props.store?.platform ?? null) || (props.hideStoreNames && subscription.provider === "store");

  const live = props.subscription && LIVE.includes(props.subscription.status) ? props.subscription : null;
  const manageClass =
    "inline-flex min-h-11 items-center gap-2 rounded-2xl border border-amber-400/60 px-4 text-sm font-bold text-amber-700 !no-underline transition hover:bg-amber-50 disabled:opacity-50 dark:text-amber-300 dark:hover:bg-amber-400/10";
  const planName = (plan: string) =>
    plan === "premium_monthly" || plan === "premium_yearly"
      ? t(`billing.plans.${plan}`)
      : plan === "coach_starter" || plan === "coach_pro" || plan === "coach_elite"
        ? t(`billing.plans.${plan}.name`)
        : plan;

  const redirectTo = async (path: "/api/billing/checkout" | "/api/billing/portal", body: object, next: Busy) => {
    setBusy(next);
    setError(null);
    try {
      const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (response.ok && data?.url) {
        // The website leaves for Stripe (the button stays busy); the Android app opens it in a browser tab and stays
        if ((await stripePage.open(data.url)) === "page") return;
        setConfirming(null);
      } else {
        setError(data?.error === "PAYMENTS_OFF" ? t("billing.payments_off") : t("billing.error_checkout"));
      }
    } catch {
      setError(t("billing.error_checkout"));
    }
    setBusy(null);
  };

  const openPortal = () => redirectTo("/api/billing/portal", { locale }, { kind: "portal" });

  /** In the iPhone app: the App Store's purchase sheet, then the access read again (a plan change stays in its group). */
  const buyInStore = async (plan: PlanKey) => {
    setBusy({ kind: "store", plan });
    setError(null);
    setStoreNotice(null);
    const outcome = await storeApp.buy(plan);
    setBusy(null);
    if (outcome === "done") {
      setStoreNotice(t("billing.store.success"));
      resetAccess();
      router.refresh();
    } else if (outcome === "pending") setStoreNotice(t("billing.store.pending", { store }));
    else if (outcome === "error") setError(t("billing.store.error"));
  };

  const restoreInStore = async () => {
    setBusy({ kind: "restore" });
    setError(null);
    setStoreNotice(null);
    const outcome = await storeApp.restore();
    setBusy(null);
    if (outcome === "done") {
      setStoreNotice(t("billing.store.restored"));
      resetAccess();
      router.refresh();
    } else if (outcome === "nothing") setStoreNotice(t("billing.store.nothing_to_restore", { store }));
    else setError(t("billing.store.error"));
  };
  const checkout = (plan: PlanKey) =>
    redirectTo("/api/billing/checkout", { plan, locale, acceptTerms: true, waiveWithdrawal: true }, { kind: "checkout", plan });

  /**
   * Under a button that leads to the store's purchase sheet (App Store guideline 3.1.2): the free trial when this store
   * account can get it, the price after it with its period, and how the renewal is stopped in this store. Not under the
   * current plan, nor while a subscription bought outside the app is in force (it is changed where it was bought).
   */
  const storeTerms = (plan: PlanKey, dark: boolean) => {
    const offer = storeApp.offers[plan];
    if (!props.store || !offer || live?.plan === plan || (live && outsideApp(live))) return null;
    const price = { price: offer.priceString, period: periodOf(plan) };
    return (
      <div className={cn("mt-2 space-y-0.5 text-center text-xs leading-snug", dark ? "text-white/70" : "text-slate-500 dark:text-slate-400")}>
        <p className={cn("font-bold", dark ? "text-white/90" : "text-slate-700 dark:text-slate-200")}>
          {hasTrial(plan)
            ? t("billing.store.price_after_trial", { trial: trialLabel(trialDaysOf(plan)), ...price })
            : t("billing.store.price", price)}
        </p>
        <p>{t("billing.store.renewal_ios")}</p>
      </div>
    );
  };

  /** The FAQ answer, told for the App Store (its account, its settings, its button) in the iPhone app. */
  const faqAnswer = (key: "cancel" | "trial" | "coach" | "student") => {
    if (!props.store || (key !== "cancel" && key !== "trial")) return t(`billing.faq.${key}_a`);
    if (key === "trial") return t("billing.faq.trial_a_ios");
    return t("billing.faq.cancel_a_ios", { manage: t("billing.store.manage", { store }), section: t("billing.current.title") });
  };

  /** The button of a paid plan, from the member's situation. */
  const planAction = (plan: PlanKey, highlight: boolean) => {
    const base = cn(
      "flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-black !no-underline transition disabled:cursor-not-allowed disabled:opacity-50",
      highlight
        ? "bg-gradient-to-r from-amber-400 to-orange-500 text-amber-950 shadow-md shadow-amber-500/30 hover:brightness-105 rtl:bg-gradient-to-l"
        : "border border-amber-400/60 text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-400/10",
    );
    if (!props.signedIn) {
      const back = `/${locale}/abonnement?plan=${plan}`;
      return (
        <Link className={base} href={`/${locale}/auth/signup?redirect=${encodeURIComponent(back)}`}>
          {t("billing.cta_signup")}
        </Link>
      );
    }
    if (live?.plan === plan) {
      return (
        <button className={base} disabled type="button">
          <CheckCircle2 aria-hidden className="h-4 w-4" />
          {t("billing.cta_current")}
        </button>
      );
    }
    if (inStore) {
      // A subscription taken on the website or in the other platform's store is changed there; one of this store is
      // replaced in the store
      if (live && outsideApp(live)) {
        return (
          <button className={base} disabled type="button">
            {t("billing.cta_change")}
          </button>
        );
      }
      const offer = storeApp.offers[plan];
      const loading = busy?.kind === "store" && busy.plan === plan;
      return (
        <button className={base} disabled={!offer || busy !== null} onClick={() => buyInStore(plan)} type="button">
          {loading ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <Crown aria-hidden className="h-4 w-4" />}
          {live ? t("billing.cta_change") : hasTrial(plan) ? trialLabel(trialDaysOf(plan), true) : t("billing.cta_subscribe")}
        </button>
      );
    }
    if (live?.provider === "store") {
      // Without the store's name in the Galaxy Store build: "My subscription" above says it is managed where it was bought
      return (
        <button className={base} disabled type="button">
          {outsideApp(live) ? t("billing.cta_change") : t("billing.store.managed_in_store", { store: storeOf(live) })}
        </button>
      );
    }
    if (live) {
      return (
        <button className={base} disabled={!props.payments || busy !== null} onClick={openPortal} type="button">
          {t("billing.cta_change")}
        </button>
      );
    }
    const loading = busy?.kind === "checkout" && busy.plan === plan;
    return (
      <button className={base} disabled={!props.payments || busy !== null} onClick={() => setConfirming(plan)} type="button">
        {loading ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <Crown aria-hidden className="h-4 w-4" />}
        {hasTrial(plan) ? trialLabel(trialDaysOf(plan), true) : t("billing.cta_subscribe")}
      </button>
    );
  };

  const premiumPlan: PlanKey = interval === "year" ? "premium_yearly" : "premium_monthly";
  const premium = offerOf(premiumPlan);
  const yearlySaving = inStore
    ? storeYearlySavingPercent(storeApp.offers)
    : yearlySavingPercent(props.offers.premium_monthly.amountCents, props.offers.premium_yearly.amountCents);
  // The coach's -20 % for students is a website offer (Stripe coupon)
  const studentDiscount = props.studentDiscount && !inStore;
  const premiumPrice = studentDiscount ? { ...premium, amountCents: discountedCents(premium.amountCents) } : premium;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-3 pb-10 pt-3 sm:px-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0c0a09] via-[#1c1917] to-[#451a03] p-6 text-white shadow-xl ring-1 ring-amber-400/25 sm:p-8 rtl:bg-gradient-to-bl">
        <div aria-hidden className="pointer-events-none absolute -end-16 -top-20 h-56 w-56 rounded-full bg-amber-500/30 blur-3xl" />
        <p className="relative text-[11px] font-bold uppercase tracking-[0.3em] text-amber-300">SahaFit</p>
        <h1 className="relative mt-1 text-3xl font-black tracking-tight sm:text-4xl">{t("billing.page_title")}</h1>
        <p className="relative mt-2 max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">{t("billing.page_subtitle")}</p>
      </section>

      {/* Return from Stripe */}
      {props.checkout === "success" && live && (
        <p className="flex items-start gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-50 p-4 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100" role="status">
          <Sparkles aria-hidden className="mt-0.5 h-5 w-5 flex-none" />
          <span>
            <strong className="block text-base">{t("billing.success.title", { plan: planName(live.plan) })}</strong>
            {t("billing.success.text")}
          </span>
        </p>
      )}
      {(props.checkout === "pending" || (props.checkout === "success" && !live)) && (
        <p className="rounded-2xl border border-amber-400/40 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-100" role="status">
          {t("billing.success.pending")}
        </p>
      )}
      {props.checkout === "cancel" && (
        <p className="rounded-2xl border border-slate-300 bg-slate-50 p-4 text-sm text-slate-700 dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-200" role="status">
          {t("billing.cancelled")}
        </p>
      )}

      {/* My subscription */}
      {props.signedIn && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#1a1714]">
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
            <Crown aria-hidden className="h-5 w-5 text-amber-500" />
            {t("billing.current.title")}
          </h2>
          <div className="mt-2 space-y-1 text-sm text-slate-700 dark:text-slate-200">
            {props.source === "admin" && <p>{t("billing.current.admin")}</p>}
            {live && (
              <>
                <p className="font-bold">{t("billing.current.plan", { plan: planName(live.plan) })}</p>
                {live.status === "trialing" && live.trialEnd && <p>{t("billing.current.trial_until", { date: dateTimeText(live.trialEnd) })}</p>}
                {live.status === "past_due" && <p className="font-semibold text-red-600 dark:text-red-400">{t("billing.current.past_due")}</p>}
                {live.cancelAtPeriodEnd && live.currentPeriodEnd ? (
                  <p>{t("billing.current.ends", { date: dateText(live.currentPeriodEnd) })}</p>
                ) : (
                  live.status !== "trialing" && live.currentPeriodEnd && <p>{t("billing.current.renews", { date: dateText(live.currentPeriodEnd) })}</p>
                )}
              </>
            )}
            {!live &&
              props.source === "grant" &&
              (props.tier !== "free" && props.tier !== "premium" ? (
                // A coach plan offered by the admin: named like a subscription, without a renewal date
                <p className="font-bold">{t("billing.current.plan", { plan: planName(props.tier) })}</p>
              ) : (
                <p>{props.premiumUntil ? t("billing.current.grant_until", { date: dateText(props.premiumUntil) }) : t("billing.current.grant")}</p>
              ))}
            {!live && props.source === null && <p>{t("billing.current.free")}</p>}
            {props.students !== null && (
              <p className="flex items-center gap-1.5">
                <Users aria-hidden className="h-4 w-4 text-amber-500" />
                {props.maxStudents === null
                  ? t("billing.current.students_unlimited", { used: props.students })
                  : t("billing.current.students", { used: props.students, max: props.maxStudents })}
              </p>
            )}
          </div>
          {props.subscription && outsideApp(props.subscription) ? (
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{t("billing.store.managed_elsewhere")}</p>
          ) : props.subscription?.provider === "store" ? (
            <div className="mt-4">
              {inStore && storeApp.managementUrl ? (
                <a className={manageClass} href={storeApp.managementUrl} rel="noopener noreferrer" target="_blank">
                  {t("billing.store.manage", { store: storeOf(props.subscription) })}
                </a>
              ) : (
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  {t("billing.store.managed_in_store", { store: storeOf(props.subscription) })}
                </p>
              )}
            </div>
          ) : (
            props.subscription &&
            props.payments && (
              <div className="mt-4">
                <button className={manageClass} disabled={busy !== null} onClick={openPortal} type="button">
                  {busy?.kind === "portal" && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />}
                  {t("billing.current.manage")}
                </button>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("billing.current.manage_hint")}</p>
              </div>
            )
          )}
          {inStore && (
            <button
              className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-slate-600 underline-offset-2 hover:underline disabled:opacity-50 dark:text-slate-300"
              disabled={busy !== null || !props.store?.apiKey}
              onClick={restoreInStore}
              type="button"
            >
              {busy?.kind === "restore" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <RotateCcw aria-hidden className="h-4 w-4" />}
              {t("billing.store.restore")}
            </button>
          )}
        </section>
      )}

      {stripePage.refreshing && (
        <p className="flex items-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-50 p-3 text-sm font-semibold text-amber-900 dark:bg-amber-500/10 dark:text-amber-100" role="status">
          <LoaderCircle aria-hidden className="h-4 w-4 flex-none animate-spin" />
          {t("billing.app_payment.refreshing")}
        </p>
      )}
      {storeNotice && (
        <p className="flex items-start gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-50 p-4 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100" role="status">
          <Sparkles aria-hidden className="mt-0.5 h-5 w-5 flex-none" />
          {storeNotice}
        </p>
      )}
      {error && (
        <p className="rounded-2xl bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300" role="alert">
          {error}
        </p>
      )}
      {!inStore && !props.payments && (
        <p className="rounded-2xl bg-amber-50 p-3 text-center text-sm font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">{t("billing.payments_off")}</p>
      )}
      {inStore && props.signedIn && storeApp.status !== "ready" && (
        <p className="flex items-center justify-center gap-2 rounded-2xl bg-amber-50 p-3 text-center text-sm font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          {storeApp.status === "loading" && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />}
          {storeApp.status === "loading" ? t("billing.store.loading", { store }) : t("billing.store.unavailable", { store })}
        </p>
      )}

      {/* Athlete / coach */}
      <div className="mx-auto flex w-full max-w-sm rounded-full bg-slate-200 p-1 dark:bg-white/10" role="tablist">
        {(["athlete", "coach"] as const).map((value) => (
          <button
            aria-selected={tab === value}
            className={cn(
              "min-h-11 flex-1 rounded-full text-sm font-black transition",
              tab === value ? "bg-gradient-to-r from-amber-400 to-orange-500 text-amber-950 shadow" : "text-slate-600 dark:text-slate-300",
            )}
            key={value}
            onClick={() => setTab(value)}
            role="tab"
            type="button"
          >
            {value === "athlete" ? t("billing.tab_athlete") : t("billing.tab_coach")}
          </button>
        ))}
      </div>

      {tab === "athlete" ? (
        <section className="space-y-4">
          <div className="flex items-center justify-center gap-2">
            {(["month", "year"] as const).map((value) => (
              <button
                aria-pressed={interval === value}
                className={cn(
                  "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-bold transition",
                  interval === value
                    ? "border-amber-400 bg-amber-400/15 text-amber-800 dark:text-amber-200"
                    : "border-slate-300 text-slate-600 dark:border-white/15 dark:text-slate-300",
                )}
                key={value}
                onClick={() => setBillingInterval(value)}
                type="button"
              >
                {value === "month" ? t("billing.monthly") : t("billing.yearly")}
                {value === "year" && yearlySaving > 0 && (
                  <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-black text-white">
                    {t("billing.yearly_saving", { percent: yearlySaving })}
                  </span>
                )}
              </button>
            ))}
          </div>

          {studentDiscount && (
            <p className="rounded-2xl border border-emerald-400/40 bg-emerald-50 p-3 text-center text-sm font-semibold text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">
              {t("billing.student_discount", { percent: STUDENT_DISCOUNT_PERCENT })}
            </p>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {/* Free */}
            <article className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#1a1714]">
              <h2 className="text-xl font-black text-slate-900 dark:text-white">{t("billing.plans.free.name")}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">{t("billing.plans.free.tagline")}</p>
              <p className="mt-4 text-4xl font-black text-slate-900 dark:text-white">{euros(0)}</p>
              <FeatureList
                items={[
                  t("billing.features.free_workout"),
                  t("billing.features.free_timers"),
                  t("billing.features.free_calculators"),
                  t("billing.features.free_beginner"),
                  t("billing.features.free_videos"),
                  t("billing.features.free_ai"),
                ]}
              />
              {!props.signedIn && (
                <Link
                  className="mt-5 flex min-h-12 w-full items-center justify-center rounded-2xl border border-slate-300 px-4 text-sm font-black text-slate-700 !no-underline dark:border-white/15 dark:text-slate-200"
                  href={`/${locale}/auth/signup`}
                >
                  {t("billing.cta_free")}
                </Link>
              )}
            </article>

            {/* Premium */}
            <article className="relative flex flex-col rounded-3xl border-2 border-amber-400 bg-gradient-to-br from-[#1c1917] via-[#231b12] to-[#3b2410] p-5 text-white shadow-[0_24px_60px_-28px_rgba(245,158,11,0.8)] rtl:bg-gradient-to-bl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-xl font-black">
                    <Crown aria-hidden className="h-5 w-5 text-amber-400" />
                    {t("billing.plans.premium.name")}
                  </h2>
                  <p className="text-sm text-white/70">{t("billing.plans.premium.tagline")}</p>
                </div>
                {hasTrial(premiumPlan) && (
                  <span className="rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-black uppercase text-amber-950">
                    {trialLabel(trialDaysOf(premiumPlan))}
                  </span>
                )}
              </div>
              {inStore ? (
                <StorePrice suffix={periodOf(premiumPlan)} text={storeApp.offers[premiumPlan]?.priceString ?? null} />
              ) : (
                <Price
                  amount={premium.amountCents}
                  discounted={studentDiscount ? discountedCents(premium.amountCents) : null}
                  euros={euros}
                  suffix={periodOf(premiumPlan)}
                />
              )}
              {!inStore && premium.interval === "year" && (
                <p className="text-sm font-semibold text-amber-300">
                  {t("billing.equivalent", {
                    price: euros(monthlyEquivalentCents(premiumPrice)),
                  })}
                </p>
              )}
              <FeatureList
                dark
                items={[
                  t("billing.features.premium_levels"),
                  t("billing.features.premium_gps"),
                  t("billing.features.premium_rounds"),
                  t("billing.features.premium_fridge"),
                  t("billing.features.premium_heart"),
                  t("billing.features.premium_ai"),
                ]}
              />
              <div className="mt-5">{planAction(premiumPlan, true)}</div>
              {storeTerms(premiumPlan, true)}
              <p className="mt-2 text-center text-xs text-white/60">{t("billing.no_commitment")}</p>
            </article>
          </div>
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-3">
          {COACH_PLAN_ORDER.map((plan: CoachPlanKey) => {
            const definition = offerOf(plan);
            const highlight = plan === "coach_pro";
            return (
              <article
                className={cn(
                  "relative flex flex-col rounded-3xl p-5",
                  highlight
                    ? "border-2 border-amber-400 bg-gradient-to-br from-[#1c1917] via-[#231b12] to-[#3b2410] text-white shadow-[0_24px_60px_-28px_rgba(245,158,11,0.8)] rtl:bg-gradient-to-bl"
                    : "border border-slate-200 bg-white dark:border-white/10 dark:bg-[#1a1714]",
                )}
                key={plan}
              >
                {highlight && (
                  <span className="absolute -top-3 start-5 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-black uppercase text-amber-950 shadow">
                    {t("billing.popular")}
                  </span>
                )}
                <h2 className={cn("text-xl font-black", !highlight && "text-slate-900 dark:text-white")}>{t(`billing.plans.${plan}.name`)}</h2>
                <p className={cn("text-sm", highlight ? "text-white/70" : "text-slate-500 dark:text-slate-400")}>{t(`billing.plans.${plan}.tagline`)}</p>
                {inStore ? (
                  <StorePrice dark={highlight} suffix={t("billing.per_month")} text={storeApp.offers[plan]?.priceString ?? null} />
                ) : (
                  <Price amount={definition.amountCents} dark={highlight} discounted={null} euros={euros} suffix={t("billing.per_month")} />
                )}
                <p className={cn("flex items-center gap-1.5 text-sm font-bold", highlight ? "text-amber-300" : "text-amber-700 dark:text-amber-300")}>
                  <Users aria-hidden className="h-4 w-4" />
                  {t(`billing.plans.${plan}.students`)}
                </p>
                <FeatureList
                  dark={highlight}
                  items={[
                    t("billing.features.coach_premium"),
                    t("billing.features.coach_logo"),
                    t("billing.features.coach_programs"),
                    t("billing.features.coach_alerts"),
                    // The students' discount is a website offer (Stripe coupon): not promised in the store app
                    ...(definition.studentDiscount && !inStore ? [t("billing.features.coach_discount")] : []),
                  ]}
                />
                <div className="mt-5">{planAction(plan, highlight)}</div>
                {storeTerms(plan, highlight)}
                <p className={cn("mt-2 text-center text-xs", highlight ? "text-white/60" : "text-slate-500 dark:text-slate-400")}>
                  {/* In the app, the trial is told under the button with the price after it */}
                  {hasTrial(plan) && !inStore ? `${trialLabel(trialDaysOf(plan))} · ` : ""}
                  {t("billing.no_commitment")}
                </p>
              </article>
            );
          })}
        </section>
      )}

      <p className="flex items-start justify-center gap-2 text-center text-xs text-slate-500 dark:text-slate-400">
        <ShieldCheck aria-hidden className="h-4 w-4 flex-none text-emerald-500" />
        {inStore ? t("billing.store.secure", { store }) : t("billing.secure")}
      </p>
      {/* The stores ask for working links to the terms of use and the privacy policy (the renewal terms are under each button) */}
      {inStore && (
        <div className="space-y-1 text-center text-xs text-slate-500 dark:text-slate-400">
          <p>
            {t("billing.store.terms", {
              link: (
                <Link className="font-bold text-amber-700 underline dark:text-amber-300" href={`/${locale}/legal/sales`}>
                  {t("billing.consent_terms_link")}
                </Link>
              ),
            })}
          </p>
          <p className="flex flex-wrap justify-center gap-x-3">
            <Link className="font-bold text-amber-700 underline dark:text-amber-300" href={`/${locale}/legal/terms`}>
              {t("commons.terms")}
            </Link>
            <Link className="font-bold text-amber-700 underline dark:text-amber-300" href={`/${locale}/legal/privacy`}>
              {t("commons.privacy")}
            </Link>
          </p>
        </div>
      )}

      {/* FAQ */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#1a1714]">
        <h2 className="mb-3 text-lg font-black text-slate-900 dark:text-white">{t("billing.faq_title")}</h2>
        <div className="divide-y divide-slate-200 dark:divide-white/10">
          {(inStore ? (["cancel", "trial", "coach"] as const) : (["cancel", "trial", "coach", "student"] as const)).map((key) => (
            <details className="group py-3" key={key}>
              <summary className="cursor-pointer list-none font-bold text-slate-800 dark:text-slate-100">{t(`billing.faq.${key}_q`)}</summary>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{faqAnswer(key)}</p>
            </details>
          ))}
        </div>
        <p className="mt-3 text-sm">
          <Link className="font-bold text-amber-700 dark:text-amber-300" href={`/${locale}/legal/sales`}>
            {t("billing.terms.title")}
          </Link>
        </p>
      </section>

      {confirming && (
        <ConfirmCheckout
          busy={busy?.kind === "checkout"}
          discount={props.studentDiscount}
          euros={euros}
          key={confirming}
          offer={props.offers[confirming]}
          onClose={() => setConfirming(null)}
          onConfirm={(plan) => checkout(plan)}
          plan={confirming}
          trial={hasTrial(confirming)}
        />
      )}
    </main>
  );
}

/** A price as the store formats it (the phone's currency), "—" until the store answers. */
function StorePrice({ text, suffix, dark = true }: { text: string | null; suffix: string; dark?: boolean }) {
  return (
    <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
      <span className={cn("text-4xl font-black", !dark && "text-slate-900 dark:text-white")}>{text ?? "—"}</span>
      <span className={cn("text-sm font-semibold", dark ? "opacity-70" : "text-slate-500 dark:text-slate-400")}>{suffix}</span>
    </p>
  );
}

function Price({
  amount,
  discounted,
  euros,
  suffix,
  dark = true,
}: {
  amount: number;
  discounted: number | null;
  euros: (cents: number) => string;
  suffix: string;
  dark?: boolean;
}) {
  return (
    <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
      {discounted !== null && <span className="text-lg font-bold line-through opacity-60">{euros(amount)}</span>}
      <span className={cn("text-4xl font-black", !dark && "text-slate-900 dark:text-white")}>{euros(discounted ?? amount)}</span>
      <span className={cn("text-sm font-semibold", dark ? "opacity-70" : "text-slate-500 dark:text-slate-400")}>{suffix}</span>
    </p>
  );
}

function FeatureList({ items, dark = false }: { items: string[]; dark?: boolean }) {
  return (
    <ul className="mt-4 space-y-2">
      {items.map((item) => (
        <li className={cn("flex items-start gap-2 text-sm leading-snug", dark ? "text-white/90" : "text-slate-700 dark:text-slate-200")} key={item}>
          <Check aria-hidden className="mt-0.5 h-4 w-4 flex-none text-amber-500" />
          {item}
        </li>
      ))}
    </ul>
  );
}

/**
 * Before Stripe: what will be charged and when, the terms of sale, and the request for immediate access (the 14-day
 * withdrawal period is waived). Both boxes are required; the server checks them again.
 */
function ConfirmCheckout({
  plan,
  offer,
  trial,
  discount,
  busy,
  euros,
  onClose,
  onConfirm,
}: {
  plan: PlanKey;
  /** Current price and trial of the plan. */
  offer: PlanOffer;
  /** The member gets the free trial (first subscription, and the plan has one). */
  trial: boolean;
  discount: boolean;
  busy: boolean;
  euros: (cents: number) => string;
  onClose: () => void;
  onConfirm: (plan: PlanKey) => void;
}) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [terms, setTerms] = useState(false);
  const [withdrawal, setWithdrawal] = useState(false);
  const trialLabel = useTrialLabel();
  // The Android app opens Stripe in a browser tab: said before it opens
  const androidApp = useNativePlatform() === "android";
  const definition = PLANS[plan];
  const amount = discount && definition.product === "premium" ? discountedCents(offer.amountCents) : offer.amountCents;
  const name =
    plan === "premium_monthly" || plan === "premium_yearly" ? t(`billing.plans.${plan}`) : t(`billing.plans.${plan as CoachPlanKey}.name`);

  return (
    <Dialog onOpenChange={(open) => !open && !busy && onClose()} open>
      <DialogContent className="max-w-md rounded-3xl border-amber-400/40 bg-white p-5 dark:bg-[#1a1714] [&>button:last-child]:hidden">
        <div className="flex items-start justify-between gap-3">
          <DialogTitle className="text-xl font-black">{name}</DialogTitle>
          <button aria-label={t("billing.lock.close")} className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" onClick={onClose} type="button">
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>
        <p className="text-3xl font-black">
          {euros(amount)} <span className="text-sm font-semibold text-slate-500">{definition.interval === "year" ? t("billing.per_year") : t("billing.per_month")}</span>
        </p>
        {trial && <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{trialLabel(offer.trialDays)}</p>}
        <label className="flex items-start gap-3 text-sm">
          <input checked={terms} className="checkbox checkbox-warning mt-0.5" onChange={(event) => setTerms(event.target.checked)} type="checkbox" />
          <span>
            {t("billing.consent_terms", {
              link: (
                <Link className="font-bold text-amber-700 underline dark:text-amber-300" href={`/${locale}/legal/sales`} target="_blank">
                  {t("billing.consent_terms_link")}
                </Link>
              ),
            })}
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input checked={withdrawal} className="checkbox checkbox-warning mt-0.5" onChange={(event) => setWithdrawal(event.target.checked)} type="checkbox" />
          <span>{t("billing.consent_withdrawal")}</span>
        </label>
        {!(terms && withdrawal) && <p className="text-xs text-slate-500 dark:text-slate-400">{t("billing.consent_required")}</p>}
        <button
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 text-sm font-black text-amber-950 shadow-md disabled:opacity-50 rtl:bg-gradient-to-l"
          disabled={!(terms && withdrawal) || busy}
          onClick={() => onConfirm(plan)}
          type="button"
        >
          {busy ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <ShieldCheck aria-hidden className="h-4 w-4" />}
          {busy ? t("billing.redirecting") : trial ? trialLabel(offer.trialDays, true) : t("billing.cta_subscribe")}
        </button>
        <p className="text-center text-xs text-slate-500 dark:text-slate-400">{t("billing.secure")}</p>
        {androidApp && <p className="text-center text-xs text-slate-500 dark:text-slate-400">{t("billing.app_payment.tab_hint")}</p>}
      </DialogContent>
    </Dialog>
  );
}
