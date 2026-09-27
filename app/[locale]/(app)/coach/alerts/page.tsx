import { redirect } from "next/navigation";
import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { prisma } from "@/shared/lib/prisma";
import { PushToggle } from "@/features/push/ui/push-toggle";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { SignalList } from "@/features/coach-alerts/ui/signal-list";
import { SignalFilters } from "@/features/coach-alerts/ui/signal-filters";
import { listSignalsForCoach, parseSignalFilter } from "@/features/coach-alerts/server/list-signals";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getI18n();
  return { title: t("coach_alerts.meta_title"), robots: { index: false } };
}

interface CoachAlertsPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ status?: string }>;
}

/** A coach's alerts about the members following their programs, drawn by the AI coach from their messages. */
export default async function CoachAlertsPage({ params, searchParams }: CoachAlertsPageProps) {
  const { locale } = await params;
  const user = await serverAuth();
  if (!user) redirect(`/${locale}/auth/signin`);
  const profile = await prisma.user.findUnique({ where: { id: user.id }, select: { onboardingPreferences: true } });
  if (parseFitnessProfile(profile?.onboardingPreferences).accountType !== "coach") redirect(`/${locale}/profile`);

  const filter = parseSignalFilter((await searchParams).status);
  const [t, items] = await Promise.all([getI18n(), listSignalsForCoach(user.id, filter)]);

  return (
    <main className="space-y-4 px-4 py-5 sm:px-6">
      <header>
        <h1 className="text-2xl font-black tracking-tight">{t("coach_alerts.title")}</h1>
        <p className="mt-1 text-sm text-base-content/70">{t("coach_alerts.subtitle")}</p>
      </header>
      <PushToggle />
      <SignalFilters current={filter} hrefFor={(status) => `/${locale}/coach/alerts${status === "open" ? "" : `?status=${status}`}`} />
      <SignalList items={items} viewer="coach" />
      <p className="text-xs text-base-content/60">{t("coach_alerts.disclaimer")}</p>
    </main>
  );
}
