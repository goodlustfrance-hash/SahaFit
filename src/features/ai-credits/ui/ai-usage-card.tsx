import Link from "next/link";
import { ChefHat, MessageCircle } from "lucide-react";
import { getI18n } from "locales/server";

import { getFridgeAllowance } from "@/features/fridge/server/fridge-quota.server";
import { dailyLimitOf } from "@/features/ai-coach/server/limits.server";
import { messagesUsedToday } from "@/features/ai-coach/server/conversations.server";
import { remainingMessages } from "@/features/ai-coach/model/quota";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/**
 * "Mes crédits IA" on the profile page: what is left of today's Coach IA messages and of the Chef IA analyses and menus
 * offered, read from the same counters the two tools use.
 */
export async function AiUsageCard() {
  const user = await serverAuth();
  if (!user) return null;
  const [t, limit, used, fridge] = await Promise.all([
    getI18n(),
    dailyLimitOf(user.id),
    messagesUsedToday(user.id),
    getFridgeAllowance(user.id),
  ]);
  const left = remainingMessages(limit, used);

  const rows = [
    {
      icon: MessageCircle,
      title: t("ai_usage.coach_title"),
      value: left === null ? t("ai_usage.unlimited") : t("ai_usage.coach_left", { left, limit: limit ?? 0 }),
      hint: left === null ? null : t("ai_usage.coach_hint"),
      href: "/ai-coach",
    },
    {
      icon: ChefHat,
      title: t("ai_usage.chef_title"),
      value: fridge.unlimited ? t("ai_usage.unlimited") : t("ai_usage.chef_left", { analyses: fridge.analysesLeft, menus: fridge.menusLeft }),
      hint: fridge.unlimited ? null : t("ai_usage.chef_hint"),
      href: "/tools/chef-ia",
    },
  ];

  return (
    <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800/60" id="credits">
      <h3 className="text-base font-black text-slate-900 dark:text-white">{t("ai_usage.title")}</h3>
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
    </section>
  );
}
