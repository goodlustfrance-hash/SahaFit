import Image from "next/image";
import { ChevronRight, Pencil, Sparkles } from "lucide-react";
import { Locale } from "locales/types";
import { getI18n } from "locales/server";

import { getOwnedPrograms, getPublicPrograms, type PublicProgram } from "../actions/get-public-programs.action";
import { ProgramCard } from "./program-card";

import { prisma } from "@/shared/lib/prisma";
import { getI18nField } from "@/shared/lib/i18n-mapper";
import { DeleteProgramButton } from "@/features/program-generator/ui/delete-program-button";
import { VideoRoutinesLink } from "@/features/hiit/ui/videos/video-routines-link";
import { hiitVideosHref } from "@/features/hiit/hiit-paths";
import { ProgramInvitationCard } from "@/features/coach/ui/program-invitation-card";
import { pendingInvitationsFor } from "@/features/coach/model/program-invitations";
import { getReceivedPrograms } from "@/features/coach/model/get-received-programs";
import { hasPremium } from "@/features/billing/server/access.server";
import { serverAuth } from "@/entities/user/model/get-server-session-user";
import { Link } from "@/components/ui/link";

interface ProgramsPageProps {
  locale: Locale;
}

const DISCIPLINE_ORDER = ["fitness", "pilates", "boxing", "muay_thai", "mma", "grappling"] as const;

export async function ProgramsPage({ locale }: ProgramsPageProps) {
  const t = await getI18n();
  const user = await serverAuth();
  const [programs, ownedPrograms, receivedPrograms, invitations, premium] = await Promise.all([
    getPublicPrograms(),
    user ? getOwnedPrograms(user.id) : Promise.resolve([]),
    user ? getReceivedPrograms(user.id) : Promise.resolve([]),
    user?.email ? pendingInvitationsFor(prisma, { id: user.id, email: user.email }) : Promise.resolve([]),
    hasPremium(user?.id),
  ]);

  const disciplineLabels: Record<string, string> = {
    fitness: t("fitness_profile.discipline_fitness"),
    boxing: t("fitness_profile.discipline_boxing"),
    mma: t("fitness_profile.discipline_mma"),
    muay_thai: t("fitness_profile.discipline_muay_thai"),
    grappling: t("fitness_profile.discipline_grappling"),
    pilates: t("fitness_profile.discipline_pilates"),
  };

  // Catalogue grouped by discipline; programs made in the admin area with another category come last
  const groups = new Map<string, PublicProgram[]>();
  for (const key of DISCIPLINE_ORDER) groups.set(key, []);
  for (const program of programs) {
    const key = groups.has(program.category) ? program.category : "other";
    groups.set(key, [...(groups.get(key) ?? []), program]);
  }

  return (
    <main className="flex flex-col bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
      <header className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-[#f59e0b] via-[#f59e0b] to-[#fbbf24]" />
        <div className="relative flex items-start justify-between p-6 sm:p-8">
          <div className="flex-1">
            {/* Dark text on the gold: white on it does not reach a readable contrast */}
            <h1 className="mb-3 text-2xl font-bold tracking-tight text-amber-950 sm:text-3xl">{t("programs.workout_programs")}</h1>
            <p className="max-w-lg text-base leading-relaxed text-amber-950/80 sm:text-lg">{t("programs.workout_programs_description")}</p>
          </div>
          <Image
            alt="Mascotte SahaFit"
            className="ml-4 h-16 w-16 object-contain sm:h-20 sm:w-20"
            height={80}
            priority
            src="/images/emojis/SahaFitBiceps.png"
            width={80}
          />
        </div>
      </header>

      <section className="flex-1 space-y-8 p-4 sm:p-6">
        {/* Programs a coach sent: the member answers before following them (and having that coach) */}
        {invitations.length > 0 && (
          <div>
            <h2 className="mb-3 text-xl font-bold text-slate-900 dark:text-white">{t("coach_tools.invitations_title")}</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
              {invitations.map((invitation) => (
                <ProgramInvitationCard
                  coachId={invitation.coachId}
                  coachName={invitation.coachName}
                  invitationId={invitation.id}
                  key={invitation.id}
                  programHref={`/${locale}/programs/${getI18nField(invitation.program, "slug", locale) || invitation.program.slug}`}
                  programId={invitation.program.id}
                  programTitle={getI18nField(invitation.program, "title", locale) || invitation.program.title}
                />
              ))}
            </div>
          </div>
        )}

        {/* A coach's client: the programs their coach sent come first */}
        {receivedPrograms.length > 0 && (
          <div>
            <h2 className="mb-3 text-xl font-bold text-slate-900 dark:text-white">{t("coach_tools.received_programs")}</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6" role="list">
              {receivedPrograms.map((program) => (
                <article key={program.id} role="listitem">
                  <ProgramCard locale={locale} program={program} size="medium" />
                  {program.coachName && (
                    <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">{t("coach_tools.by_coach", { name: program.coachName })}</p>
                  )}
                </article>
              ))}
            </div>
          </div>
        )}

        {/* Program generator */}
        <Link
          className="group flex items-center gap-4 rounded-2xl border-2 border-amber-500/60 bg-amber-500/10 p-4 !no-underline transition-colors hover:bg-amber-500/20 sm:p-5"
          href="/programs/generate"
        >
          <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-amber-500 text-amber-950">
            <Sparkles className="h-6 w-6" />
          </span>
          <span className="flex-1">
            <span className="block text-lg font-bold text-slate-900 dark:text-white">{t("program_generator.cta_title")}</span>
            <span className="block text-sm text-slate-600 dark:text-slate-300">{t("program_generator.cta_description")}</span>
          </span>
          <ChevronRight className="h-6 w-6 flex-none text-amber-600 transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1 dark:text-amber-400" />
        </Link>

        {/* Follow-along weight-loss sessions on video (HIIT module) */}
        <VideoRoutinesLink
          hint={t("hiit.videos.programs_card_hint")}
          href={hiitVideosHref(locale)}
          title={t("hiit.videos.programs_card_title")}
        />

        {/* The Pilates page: its moves in photos and videos, follow-along classes and its programs (listed below too) */}
        <VideoRoutinesLink
          hint={t("pilates.programs_card_hint")}
          href={`/${locale}/pilates`}
          imageSrc="/images/pilates/cover.webp"
          title={t("pilates.programs_card_title")}
        />

        {ownedPrograms.length > 0 && (
          <div>
            <h2 className="mb-3 text-xl font-bold text-slate-900 dark:text-white">{t("program_generator.my_programs")}</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6" role="list">
              {ownedPrograms.map((program) => (
                <article key={program.id} role="listitem">
                  <ProgramCard locale={locale} program={program} size="medium" />
                  <div className="flex items-center gap-3">
                    <Link
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-amber-700 !no-underline hover:text-amber-500 dark:text-amber-300"
                      href={`/programs/${program.slug}/edit`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      {t("program_editor.edit")}
                    </Link>
                    <DeleteProgramButton programId={program.id} />
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {[...groups.entries()]
          .filter(([, list]) => list.length > 0)
          .map(([key, list]) => (
            <div className="scroll-mt-24" id={key} key={key}>
              <h2 className="mb-3 text-xl font-bold text-slate-900 dark:text-white">{disciplineLabels[key] ?? t("programs.available_programs")}</h2>
              <div aria-label={disciplineLabels[key] ?? t("programs.available_programs")} className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6" role="list">
                {list.map((program) => (
                  <article key={program.id} role="listitem">
                    <ProgramCard locale={locale} locked={!premium && program.level !== "BEGINNER"} program={program} size="medium" />
                  </article>
                ))}
              </div>
            </div>
          ))}
      </section>
    </main>
  );
}
