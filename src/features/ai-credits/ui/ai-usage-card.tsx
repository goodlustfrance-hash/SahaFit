import Link from "next/link";
import { headers } from "next/headers";
import { ChefHat, Coins, MessageCircle } from "lucide-react";
import { getCurrentLocale, getI18n } from "locales/server";

import { creditBalance } from "../server/credits.server";
import { confirmCreditsCheckout } from "../server/credits-stripe.server";
import { AI_CREDIT_COST } from "../model/credits";
import { CreditsShop } from "./credits-shop";

import { storeBillingPlatformFromUserAgent } from "@/shared/lib/native/store-app";
import { getFridgeAllowance } from "@/features/fridge/server/fridge-quota.server";
import { PREMIUM_FRIDGE_MONTHLY_USES } from "@/features/fridge/model/fridge-quota";
import { getStripe } from "@/features/billing/server/stripe.server";
import { storeApiKey } from "@/features/billing/server/store.server";
import { messageAllowanceOf } from "@/features/ai-coach/server/limits.server";
import { messagesUsed } from "@/features/ai-coach/server/conversations.server";
import { AI_PREMIUM_MONTHLY_MESSAGES, remainingMessages } from "@/features/ai-coach/model/quota";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

export interface AiUsageCardProps {
  /** Back from a Stripe credits checkout: its session id (profile?credits=success&session_id=…). */
  checkoutSessionId?: string | null;
}

/**
 * "Mes crédits IA" on the profile page: the credit balance and what it pays for, what is left of the Coach IA messages
 * and of the Chef IA uses (offered once with a free account, each month with Premium: the same counters the two tools
 * use), and the packs to buy.
 */
export async function AiUsageCard({ checkoutSessionId = null }: AiUsageCardProps) {
  const user = await serverAuth();
  if (!user) return null;
  // Back from Stripe first, so the balance below already counts the pack
  const checkout = checkoutSessionId ? await confirmCreditsCheckout(user.id, checkoutSessionId) : null;
  const allowance = await messageAllowanceOf(user.id);
  const [t, locale, used, fridge, credits, requestHeaders] = await Promise.all([
    getI18n(),
    getCurrentLocale(),
    messagesUsed(user.id, allowance),
    getFridgeAllowance(user.id),
    creditBalance(user.id),
    headers(),
  ]);
  const limit = allowance.limit;
  const left = remainingMessages(limit, used);
  const offered = allowance.period === "once";
  // The App Store's packs in the iPhone app only: the Android app buys them with Stripe, like the website
  const storeApp = storeBillingPlatformFromUserAgent(requestHeaders.get("user-agent"));
  // Credits only count once the offered or monthly allowance is used up: nothing to sell when nothing is counted (admin)
  const counted = left !== null || !fridge.unlimited;

  const rows = [
    {
      icon: MessageCircle,
      title: t("ai_usage.coach_title"),
      value:
        left === null
          ? t("ai_usage.unlimited")
          : offered
            ? t("ai_usage.coach_left_free", { left, limit: limit ?? 0 })
            : t("ai_usage.coach_left", { left, limit: limit ?? 0 }),
      hint: left === null ? null : offered ? t("ai_usage.coach_hint_free", { premium: AI_PREMIUM_MONTHLY_MESSAGES }) : t("ai_usage.coach_hint"),
      href: "/ai-coach",
    },
    {
      icon: ChefHat,
      title: t("ai_usage.chef_title"),
      value: fridge.unlimited
        ? t("ai_usage.unlimited")
        : fridge.monthly
          ? t("ai_usage.chef_left_month", { left: fridge.monthly.left, limit: fridge.monthly.limit })
          : t("ai_usage.chef_left", { analyses: fridge.analysesLeft, menus: fridge.menusLeft }),
      hint: fridge.unlimited ? null : fridge.monthly ? t("ai_usage.chef_hint_month") : t("ai_usage.chef_hint", { premium: PREMIUM_FRIDGE_MONTHLY_USES }),
      href: "/tools/chef-ia",
    },
  ];

  return (
    <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800/60" id="credits">
      <h3 className="text-base font-black text-slate-900 dark:text-white">{t("ai_usage.title")}</h3>

      {counted && (
        <div className="mt-3 flex min-w-0 items-center gap-3 rounded-xl bg-gradient-to-br from-[#1c1917] to-[#3b2410] p-3 text-white rtl:bg-gradient-to-bl">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 text-amber-950">
            <Coins aria-hidden className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm text-white/75">{t("ai_credits.balance_label")}</span>
            <span className="block text-2xl font-black leading-tight">{new Intl.NumberFormat(locale).format(credits)}</span>
          </span>
        </div>
      )}

      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {rows.map(({ icon: Icon, title, value, hint, href }) => (
          <li key={href}>
            <Link
              className="flex h-full min-w-0 items-start gap-3 rounded-xl bg-slate-50 p-3 !no-underline transition-colors hover:bg-amber-500/10 dark:bg-slate-900/40"
              href={href}
            >
              <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-amber-400 text-amber-950">
                <Icon aria-hidden className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-600 dark:text-slate-300">{title}</span>
                <span className="block font-black text-slate-900 dark:text-white">{value}</span>
                {hint && <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {counted && (
        <>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {t("ai_credits.how", { coach: AI_CREDIT_COST.coachMessage, chef: AI_CREDIT_COST.chefUse })}
          </p>
          <CreditsShop
            checkout={checkout}
            payments={getStripe() !== null}
            store={storeApp ? { platform: storeApp, apiKey: storeApiKey(storeApp), userId: user.id } : null}
          />
        </>
      )}
    </section>
  );
}
