"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, LoaderCircle, ShieldCheck, Sparkles, X } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { AI_CREDIT_COST, AI_CREDIT_PACK_IDS, AI_CREDIT_PACKS, packPrice } from "../model/credits";
import { useStoreCredits } from "./use-store-credits";

import type { StoreContext } from "@/features/billing/ui/use-store-purchases";
import type { AiCreditPackId } from "../model/credits";

import { cn } from "@/shared/lib/utils";
import { useNativePlatform } from "@/shared/lib/native/use-native-app";
import { useStripePage } from "@/features/billing/ui/use-stripe-page";
import { storeName } from "@/features/billing/ui/use-store-purchases";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export interface CreditsShopProps {
  /** STRIPE_SECRET_KEY is set: the packs can be bought on the website. */
  payments: boolean;
  /**
   * The page runs in the iPhone app: the packs are the App Store's and nothing leads to Stripe. Null on the website and in
   * the Android app, which pays with Stripe in a browser tab.
   */
  store: StoreContext | null;
  /** Back from Stripe: "success" once the credits are added, "pending" while the payment is being confirmed. */
  checkout: "success" | "pending" | null;
}

/** The pack with the lowest price per credit, shown as the best price. */
const BEST_VALUE: AiCreditPackId = "credits_1000";

/**
 * The three credit packs and their purchase: Stripe Checkout on the website and in the Android app (a browser tab), the
 * App Store's sheet in the iPhone app.
 */
export function CreditsShop({ payments, store, checkout }: CreditsShopProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const router = useRouter();
  const stripePage = useStripePage("credits");
  const storeCredits = useStoreCredits(store);
  const [confirming, setConfirming] = useState<AiCreditPackId | null>(null);
  const [busy, setBusy] = useState<AiCreditPackId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const money = useMemo(() => new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }), [locale]);
  const number = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const inStore = store !== null;
  const nativePlatform = useNativePlatform();
  const iosApp = (store?.platform ?? nativePlatform) === "ios";
  // The iPhone app sells through the App Store only: never the website's payment, even if the page missed the app.
  // The Android app pays with Stripe, like the website.
  const iosWithoutStore = iosApp && !inStore;
  const storeLabel = iosApp ? storeName("ios") : "";

  /**
   * The store's own price in the iPhone app (its currency and taxes), the site's price in euros elsewhere. None (—) in
   * the iPhone app without its store: it never shows the website's prices.
   */
  const priceOf = (pack: AiCreditPackId) => {
    const storePrice = storeCredits.products[pack]?.priceString ?? null;
    return packPrice(pack, { inStore, storePrice, iosWithoutStore }, (euros) => money.format(euros));
  };

  const checkoutOnWeb = async (pack: AiCreditPackId) => {
    setBusy(pack);
    setError(null);
    try {
      const response = await fetch("/api/billing/credits/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pack, locale, acceptTerms: true, waiveWithdrawal: true }),
      });
      const data = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
      // The website leaves for Stripe; the Android app opens it in a browser tab and stays (its buttons are freed below)
      if (response.ok && data?.url) {
        if ((await stripePage.open(data.url)) === "page") return;
      } else {
        setError(data?.error === "PAYMENTS_OFF" ? t("billing.payments_off") : t("ai_credits.error"));
      }
    } catch {
      setError(t("ai_credits.error"));
    }
    setBusy(null);
    setConfirming(null);
  };

  const buyInStore = async (pack: AiCreditPackId) => {
    setBusy(pack);
    setError(null);
    setNotice(null);
    const outcome = await storeCredits.buy(pack);
    setBusy(null);
    if (outcome.status === "done") {
      setNotice(outcome.credits === null ? t("ai_credits.pending") : t("ai_credits.success"));
      router.refresh();
    } else if (outcome.status === "pending") setNotice(t("ai_credits.store_pending", { store: storeLabel }));
    else if (outcome.status === "error") {
      setError(t("ai_credits.error"));
      // The store's reason is for whoever sets the store up (Safari or Chrome inspector), not for the member
      console.warn("[ai-credits] store purchase failed:", outcome.detail);
    }
  };

  const available = inStore ? storeCredits.status === "ready" : payments && !iosWithoutStore;
  /** Why packs are greyed in the app: codes for whoever sets the store up, in the console only (members see a sentence) */
  const unavailableDetail = inStore ? storeCredits.detail : iosWithoutStore ? "NO_STORE_CONTEXT" : null;
  useEffect(() => {
    if (unavailableDetail) console.warn("[ai-credits] store packs unavailable:", unavailableDetail);
  }, [unavailableDetail]);

  return (
    <div className="mt-4">
      {checkout && !notice && (
        <p
          className="mb-3 flex items-start gap-2 rounded-xl border border-emerald-400/40 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100"
          role="status"
        >
          <Sparkles aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
          {checkout === "success" ? t("ai_credits.success") : t("ai_credits.pending")}
        </p>
      )}
      {stripePage.refreshing && (
        <p
          className="mb-3 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-50 p-3 text-sm font-semibold text-amber-900 dark:bg-amber-500/10 dark:text-amber-100"
          role="status"
        >
          <LoaderCircle aria-hidden className="h-4 w-4 flex-none animate-spin" />
          {t("billing.app_payment.refreshing")}
        </p>
      )}
      {notice && (
        <p
          className="mb-3 flex items-start gap-2 rounded-xl border border-emerald-400/40 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100"
          role="status"
        >
          <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
          {notice}
        </p>
      )}

      <h4 className="text-sm font-black text-slate-900 dark:text-white">{t("ai_credits.buy_title")}</h4>
      <ul className="mt-2 grid gap-2 sm:grid-cols-3">
        {AI_CREDIT_PACK_IDS.map((id) => {
          const pack = AI_CREDIT_PACKS[id];
          const price = priceOf(id);
          const loading = busy === id;
          return (
            <li key={id}>
              <button
                className={cn(
                  "relative flex h-full min-h-24 w-full flex-col items-start gap-1 rounded-xl border p-3 text-start transition disabled:cursor-not-allowed disabled:opacity-50",
                  id === BEST_VALUE
                    ? "border-amber-400 bg-amber-50 hover:bg-amber-100 dark:bg-amber-400/10 dark:hover:bg-amber-400/20"
                    : "border-slate-200 bg-slate-50 hover:border-amber-300 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900/40 dark:hover:bg-amber-400/10",
                )}
                disabled={!available || !price || busy !== null}
                onClick={() => (inStore ? void buyInStore(id) : setConfirming(id))}
                type="button"
              >
                {id === BEST_VALUE && (
                  <span className="absolute end-2 top-2 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase text-amber-950">
                    {t("ai_credits.best_value")}
                  </span>
                )}
                <span className="font-black text-slate-900 dark:text-white">{t("ai_credits.pack", { credits: number.format(pack.credits) })}</span>
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {t("ai_credits.pack_detail", {
                    messages: number.format(pack.credits / AI_CREDIT_COST.coachMessage),
                    chef: number.format(Math.floor(pack.credits / AI_CREDIT_COST.chefUse)),
                  })}
                </span>
                <span className="mt-auto flex items-center gap-1.5 pt-1 text-base font-black text-amber-700 dark:text-amber-300">
                  {loading && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />}
                  {price ?? "—"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        {inStore
          ? storeCredits.status === "unavailable"
            ? t("ai_credits.store_unavailable", { store: storeLabel })
            : t("ai_credits.store_secure", { store: storeLabel })
          : iosWithoutStore
            ? t("ai_credits.store_unavailable", { store: storeLabel })
            : payments
              ? t("ai_credits.secure")
              : t("billing.payments_off")}
      </p>
      {error && (
        <p className="mt-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200" role="alert">
          {error}
        </p>
      )}

      {confirming && (
        <ConfirmCredits
          busy={busy === confirming}
          onClose={() => setConfirming(null)}
          onConfirm={() => void checkoutOnWeb(confirming)}
          pack={confirming}
          price={priceOf(confirming) ?? ""}
        />
      )}
    </div>
  );
}

/**
 * Before Stripe: the pack and its price, the terms of sale, and the request for immediate access (the 14-day
 * withdrawal period is waived). Both boxes are required; the server checks them again.
 */
function ConfirmCredits({
  pack,
  price,
  busy,
  onClose,
  onConfirm,
}: {
  pack: AiCreditPackId;
  price: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [terms, setTerms] = useState(false);
  const [withdrawal, setWithdrawal] = useState(false);
  const credits = new Intl.NumberFormat(locale).format(AI_CREDIT_PACKS[pack].credits);
  // The Android app opens Stripe in a browser tab: said before it opens
  const androidApp = useNativePlatform() === "android";

  return (
    <Dialog onOpenChange={(open) => !open && !busy && onClose()} open>
      <DialogContent className="max-w-md rounded-3xl border-amber-400/40 bg-white p-5 dark:bg-[#1a1714] [&>button:last-child]:hidden">
        <div className="flex items-start justify-between gap-3">
          <DialogTitle className="text-xl font-black">{t("ai_credits.confirm_title", { credits })}</DialogTitle>
          <button aria-label={t("billing.lock.close")} className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" onClick={onClose} type="button">
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>
        <p className="text-3xl font-black">{price}</p>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t("ai_credits.confirm_text")}</p>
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
          <span>{t("ai_credits.consent_withdrawal")}</span>
        </label>
        {!(terms && withdrawal) && <p className="text-xs text-slate-500 dark:text-slate-400">{t("billing.consent_required")}</p>}
        <button
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 text-sm font-black text-amber-950 shadow-md disabled:opacity-50 rtl:bg-gradient-to-l"
          disabled={!(terms && withdrawal) || busy}
          onClick={onConfirm}
          type="button"
        >
          {busy ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <ShieldCheck aria-hidden className="h-4 w-4" />}
          {busy ? t("billing.redirecting") : t("ai_credits.pay", { price })}
        </button>
        <p className="text-center text-xs text-slate-500 dark:text-slate-400">{t("ai_credits.secure")}</p>
        {androidApp && <p className="text-center text-xs text-slate-500 dark:text-slate-400">{t("billing.app_payment.tab_hint")}</p>}
      </DialogContent>
    </Dialog>
  );
}
