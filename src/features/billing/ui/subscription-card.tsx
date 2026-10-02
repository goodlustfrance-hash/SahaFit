import Link from "next/link";
import { ChevronRight, Crown } from "lucide-react";
import { getI18n } from "locales/server";

import { getAccess } from "../server/access.server";

import { serverAuth } from "@/entities/user/model/get-server-session-user";

/** "Mon abonnement" on the profile page: the plan in force and the way to the offers or to its management. */
export async function SubscriptionCard() {
  const user = await serverAuth();
  if (!user) return null;
  const [t, access] = await Promise.all([getI18n(), getAccess(user.id)]);
  // A coach plan offered by the admin has no subscription: it is named like one
  const plan = access.subscription?.plan ?? (access.source === "grant" ? access.coachPlan : undefined);
  const label =
    access.source === "admin"
      ? t("billing.current.admin")
      : plan === "premium_monthly" || plan === "premium_yearly"
        ? t("billing.current.plan", { plan: t(`billing.plans.${plan}`) })
        : plan === "coach_starter" || plan === "coach_pro" || plan === "coach_elite"
          ? t("billing.current.plan", { plan: t(`billing.plans.${plan}.name`) })
          : access.source === "grant"
            ? t("billing.current.grant")
            : t("billing.current.free");
  const action = access.premium ? t("billing.current.manage") : t("billing.current.see_offers");

  return (
    <Link
      className="mt-4 flex min-w-0 items-center gap-3 rounded-2xl border border-amber-300/60 bg-gradient-to-br from-[#1c1917] to-[#3b2410] p-4 text-white !no-underline shadow-md transition hover:brightness-110 rtl:bg-gradient-to-bl"
      href="/abonnement"
    >
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 text-amber-950">
        <Crown aria-hidden className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-black">{t("billing.current.title")}</span>
        <span className="block text-sm text-white/75">{label}</span>
        {/* On a phone the action goes under the plan: side by side, the two texts overlapped */}
        <span className="mt-1 block text-sm font-bold text-amber-300 sm:hidden">{action}</span>
      </span>
      <span className="hidden flex-none text-sm font-bold text-amber-300 sm:block">{action}</span>
      <ChevronRight aria-hidden className="h-5 w-5 flex-none text-amber-300 rtl:rotate-180" />
    </Link>
  );
}
