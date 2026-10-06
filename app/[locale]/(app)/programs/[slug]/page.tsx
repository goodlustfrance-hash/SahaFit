import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { Metadata } from "next";
import { Locale } from "locales/types";
import { getI18n } from "locales/server";

import { generateStructuredData, StructuredDataScript } from "@/shared/lib/structured-data";
import { getServerUrl } from "@/shared/lib/server-url";
import { prisma } from "@/shared/lib/prisma";
import { getLocalizedMetadata } from "@/shared/config/localized-metadata";
import { ProgramDetailPage } from "@/features/programs/ui/program-detail-page";
import { getProgramDescription, getProgramTitle } from "@/features/programs/lib/translations-mapper";
import { generateProgramSEOKeywords } from "@/features/programs/lib/program-metadata";
import { getProgramBySlug } from "@/features/programs/actions/get-program-by-slug.action";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { pendingInvitationsFor } from "@/features/coach/model/program-invitations";
import { hasBlocked } from "@/features/coach/model/coach-blocks";
import { programSessionGate } from "@/features/billing/server/program-access.server";
import { getAccess } from "@/features/billing/server/access.server";
import { isPremiumProgram } from "@/features/billing/model/program-premium";
import { auth } from "@/features/auth/lib/better-auth";

interface ProgramDetailPageProps {
  params: Promise<{ slug: string; locale: Locale }>;
}

export async function generateMetadata({ params }: ProgramDetailPageProps): Promise<Metadata> {
  const { slug, locale } = await params;
  const t = await getI18n();
  const program = await getProgramBySlug(slug);
  const localizedData = getLocalizedMetadata(locale);

  if (!program) {
    return { title: t("programs.not_found") };
  }

  const localizedTitle = getProgramTitle(program, locale);
  const localizedDescription = getProgramDescription(program, locale);
  const seoKeywords = generateProgramSEOKeywords(program, locale, t);
  const previewImage = `${getServerUrl()}/api/og/program/${encodeURIComponent(slug)}?locale=${locale}`;
  // Its own address, not the home page's (inherited from the root layout otherwise): the shared link shows this program
  const url = `${getServerUrl()}/${locale}/programs/${encodeURIComponent(slug)}`;

  return {
    title: `${localizedTitle} - ${localizedData.title}`,
    description: localizedDescription,
    keywords: seoKeywords,
    alternates: { canonical: url },
    openGraph: {
      title: `${localizedTitle} - ${localizedData.title}`,
      description: localizedDescription,
      url,
      // The shared link's preview: SahaFit logo, title, coach and their logo (app/api/og/program/[slug])
      images: [{ url: previewImage, width: 1200, height: 630, alt: localizedTitle }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${localizedTitle} - ${localizedData.title}`,
      description: localizedDescription,
      images: [previewImage],
    },
  };
}

export default async function ProgramDetailPageRoute({ params }: ProgramDetailPageProps) {
  const { slug, locale } = await params;
  const program = await getProgramBySlug(slug);

  if (!program) {
    notFound();
  }

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  // Only a coach sends their programs to clients by e-mail; an individual (a coach's client) follows them
  const ownerId = session?.user?.id && session.user.id === program.ownerId ? session.user.id : null;
  const owner = ownerId ? await prisma.user.findUnique({ where: { id: ownerId }, select: { onboardingPreferences: true } }) : null;
  const canSendProgram = owner !== null && parseFitnessProfile(owner.onboardingPreferences).accountType === "coach";
  // Sending programs is part of the coach plans; the catalogue beyond the beginner level is Premium
  const viewer = session?.user?.id && session.user.email ? { id: session.user.id, email: session.user.email } : null;
  // Another account's program (a coach's): the viewer can report it or block its coach
  const authorId = viewer && program.ownerId && program.ownerId !== viewer.id ? program.ownerId : null;
  const [coachPlanActive, gate, [invitation], author, blocked] = await Promise.all([
    canSendProgram && ownerId ? getAccess(ownerId).then((access) => access.coachPlan !== null) : Promise.resolve(false),
    programSessionGate(session?.user?.id, program),
    // The coach's e-mail leads here: the member answers their invitation on the program's page
    viewer ? pendingInvitationsFor(prisma, viewer, program.id) : Promise.resolve([]),
    authorId ? prisma.user.findUnique({ where: { id: authorId }, select: { firstName: true, lastName: true, name: true } }) : null,
    viewer && authorId ? hasBlocked(prisma, viewer.id, authorId) : false,
  ]);
  const moderation =
    authorId && author ? { coachId: authorId, coachName: `${author.firstName} ${author.lastName}`.trim() || author.name, blocked } : null;

  // Generate Course structured data
  const localizedTitle = getProgramTitle(program, locale);
  const localizedDescription = getProgramDescription(program, locale);

  const courseStructuredData = generateStructuredData({
    type: "Course",
    locale,
    title: localizedTitle,
    description: localizedDescription,
    courseData: {
      id: program.id,
      level: program.level,
      category: program.category,
      durationWeeks: program.durationWeeks,
      sessionsPerWeek: program.sessionsPerWeek,
      sessionDurationMin: program.sessionDurationMin,
      equipment: program.equipment,
      isPremium: isPremiumProgram(program),
      participantCount: program.participantCount,
      totalSessions: program.weeks.reduce((acc, week) => acc + week.sessions.length, 0),
      totalExercises: program.weeks.reduce(
        (acc, week) => acc + week.sessions.reduce((sessAcc, session) => sessAcc + session.totalExercises, 0),
        0,
      ),
      coaches: program.coaches,
    },
  });

  // Breadcrumbs

  return (
    <>
      <StructuredDataScript data={courseStructuredData} />
      <ProgramDetailPage
        canSendProgram={canSendProgram}
        coachPlanActive={coachPlanActive}
        invitation={invitation ? { id: invitation.id, coachId: invitation.coachId, coachName: invitation.coachName } : null}
        isAuthenticated={!!session}
        locked={gate === "premium"}
        moderation={moderation}
        program={program}
      />
    </>
  );
}
