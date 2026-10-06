import { getI18n } from "locales/server";

import type { Locale } from "locales/types";

import { FitnessProfileForm } from "@/features/fitness-profile/ui/fitness-profile-form";
import { CoachProgramBanner } from "@/features/coach/ui/coach-program-banner";
import { sitePath } from "@/features/auth/lib/app-google-handoff";
import { serverAuth } from "@/entities/user/model/get-server-session-user";
import { Link } from "@/components/ui/link";

export default async function OnboardingPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { locale } = await params;
  const { next: nextParam } = await searchParams;
  const t = await getI18n();
  const user = await serverAuth();
  // The page the member signed up from (members-only page, coach program, coach offers): reached once the profile is saved
  const next = sitePath(typeof nextParam === "string" ? nextParam : null);

  return (
    <main className="mx-auto w-full max-w-2xl px-3 py-6 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t("fitness_profile.title")}</h1>
      <p className="mb-6 mt-1 text-sm text-slate-600 dark:text-slate-400">{t("fitness_profile.subtitle")}</p>

      {/* A client invited by their coach lands here after signing up: their coach's program first */}
      {user?.email && <CoachProgramBanner locale={locale} user={{ id: user.id, email: user.email }} />}

      {user ? (
        <FitnessProfileForm next={next} />
      ) : (
        <div className="rounded-2xl border border-slate-200 p-6 text-center dark:border-slate-700">
          <p className="mb-4 text-slate-700 dark:text-slate-300">{t("fitness_profile.login_required")}</p>
          <Link className="font-semibold text-amber-600 underline dark:text-amber-400" href={`/auth/signin?${new URLSearchParams({ redirect: next ? `/onboarding?next=${encodeURIComponent(next)}` : "/onboarding" })}`}>
            {t("fitness_profile.login_cta")}
          </Link>
        </div>
      )}
    </main>
  );
}
