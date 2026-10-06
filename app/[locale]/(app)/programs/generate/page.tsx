import { Metadata } from "next";
import { getI18n } from "locales/server";

import { prisma } from "@/shared/lib/prisma";
import { ProgramGeneratorForm } from "@/features/program-generator/ui/program-generator-form";
import { BlankProgramForm } from "@/features/program-generator/ui/blank-program-form";
import { GENERATOR_DISCIPLINES, GENERATOR_DURATIONS, type GeneratorInput } from "@/features/program-generator/model/build-program-plan";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { hasPremium } from "@/features/billing/server/access.server";
import { serverAuth } from "@/entities/user/model/get-server-session-user";
import { Link } from "@/components/ui/link";

export const metadata: Metadata = { robots: { index: false } };

/** `?discipline=pilates` (the links of the Pilates and Combat pages) preselects that discipline. */
const disciplineOf = (value: string | string[] | undefined): GeneratorInput["discipline"] | null =>
  (GENERATOR_DISCIPLINES as readonly string[]).includes(String(value)) ? (value as GeneratorInput["discipline"]) : null;

export default async function GenerateProgramPage({ searchParams }: { searchParams: Promise<{ discipline?: string | string[] }> }) {
  const t = await getI18n();
  const wanted = disciplineOf((await searchParams).discipline);
  const user = await serverAuth();

  const row = user ? await prisma.user.findUnique({ where: { id: user.id }, select: { onboardingPreferences: true } }) : null;
  const profile = parseFitnessProfile(row?.onboardingPreferences);

  // The form starts from the training profile, every choice can still be changed
  const wantedMinutes = profile.duration ?? 45;
  const discipline = wanted ?? profile.disciplines[0] ?? "fitness";
  const initial: GeneratorInput = {
    discipline,
    level: profile.fitnessLevel ?? "beginner",
    goals: [profile.goal ?? "stay_fit"],
    sessionsPerWeek: Math.min(6, Math.max(2, profile.weeklyFrequency)),
    sessionMinutes: GENERATOR_DURATIONS.reduce((best, d) => (Math.abs(d - wantedMinutes) < Math.abs(best - wantedMinutes) ? d : best), 45),
    weeks: 4,
    // Pilates is done on a mat, without equipment
    equipment: discipline === "pilates" ? "bodyweight" : "home",
    title: "",
  };

  // Back to the same form after signing in
  const here = encodeURIComponent(wanted ? `/programs/generate?discipline=${wanted}` : "/programs/generate");

  return (
    <main className="mx-auto w-full max-w-2xl px-3 py-6 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t("program_generator.page_title")}</h1>
      <p className="mb-6 mt-1 text-sm text-slate-600 dark:text-slate-400">
        {profile.accountType === "coach" ? t("program_generator.page_subtitle_coach") : t("program_generator.page_subtitle")}
      </p>

      {user ? (
        <ProgramGeneratorForm initial={initial} isCoach={profile.accountType === "coach"} premium={await hasPremium(user.id)} />
      ) : (
        <div className="rounded-2xl border border-slate-200 p-6 text-center dark:border-slate-700">
          <p className="mb-4 text-slate-700 dark:text-slate-300">{t("program_generator.login_required")}</p>
          <div className="flex flex-col items-center gap-2">
            <Link className="font-semibold text-amber-600 underline dark:text-amber-400" href={`/auth/signin?redirect=${here}`}>
              {t("commons.login")}
            </Link>
            <Link className="font-semibold text-amber-600 underline dark:text-amber-400" href={`/auth/signup?redirect=${here}`}>
              {t("commons.register")}
            </Link>
          </div>
        </div>
      )}

      {user && (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-700 dark:bg-slate-800/60">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t("program_editor.blank_title")}</h2>
          <p className="mb-4 mt-1 text-sm text-slate-600 dark:text-slate-400">{t("program_editor.blank_description")}</p>
          <BlankProgramForm />
        </div>
      )}
    </main>
  );
}
