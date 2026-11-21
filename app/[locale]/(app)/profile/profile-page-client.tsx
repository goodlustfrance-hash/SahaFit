"use client";
import { type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "locales/client";

import { paths } from "@/shared/constants/paths";
import { WorkoutSessionList } from "@/features/workout-session/ui/workout-session-list";
import { WorkoutSessionHeatmap } from "@/features/workout-session/ui/workout-session-heatmap";
import { useWorkoutSessions } from "@/features/workout-session/model/use-workout-sessions";
import { ProfileRunsSection } from "@/features/running/ui/cards/profile-runs-section";
import { FitnessProfileCard } from "@/features/fitness-profile/ui/fitness-profile-card";
import { useSession } from "@/features/auth/lib/auth-client";
import { AndroidAppVersionEntry } from "@/features/android-app/ui/android-app-version-entry";
import { LocalAlert } from "@/components/ui/local-alert";
import { Button } from "@/components/ui/button";

interface ProfilePageClientProps {
  /** Server-rendered coach area (logo + clients list), passed in so it can be fetched server-side. */
  coachTools: ReactNode;
  /** Server-rendered list of the coaches the member blocked, to unblock them (nothing when there is none). */
  blockedCoaches: ReactNode;
  /** Server-rendered "Mon abonnement" card. */
  subscription: ReactNode;
  /** Server-rendered "Mes crédits IA" card (Coach IA and Chef IA allowances). */
  aiUsage: ReactNode;
  /** Server-rendered account deletion (with what happens to the subscription). */
  deleteAccount: ReactNode;
  /** Server-rendered legal pages, in the store apps only (they have no footer); nothing in a browser. */
  legalLinks: ReactNode;
  /** Server-rendered "Recevoir les nouveautés par e-mail" switch (the e-mails' unsubscribe page links to it). */
  newsEmail: ReactNode;
  /** The member signed in when the server rendered the page, null for a visitor. */
  serverUser: { name: string } | null;
}

export function ProfilePageClient(props: ProfilePageClientProps) {
  const { coachTools, blockedCoaches, subscription, aiUsage, deleteAccount, legalLinks, newsEmail, serverUser } = props;
  const router = useRouter();
  const t = useI18n();
  const { data: sessions = [] } = useWorkoutSessions();
  // The server's answer until the browser has its own session: both render the same page, whichever arrives first
  const { data: clientSession, isPending } = useSession();
  const signedIn = isPending ? serverUser !== null : Boolean(clientSession);
  const name = clientSession?.user?.name ?? serverUser?.name;
  const isCoach = (clientSession?.user as { accountType?: string } | undefined)?.accountType === "coach";
  // Shortcuts to the parts of the page, so a long profile still reads as a few clear blocks
  const sections = [
    { id: "compte", label: t("profile.section_account") },
    { id: "profil-sportif", label: t("profile.section_sport") },
    ...(isCoach ? [{ id: "espace-coach", label: t("coach_tools.title") }] : []),
    { id: "activite", label: t("profile.section_activity") },
  ];
  const sectionTitle = "text-xl font-black text-slate-900 dark:text-white";

  const values: Record<string, number> = {};
  sessions.forEach((session) => {
    const date = session.startedAt.slice(0, 10);
    values[date] = (values[date] || 0) + 1;
  });

  const until =
    sessions.length > 0
      ? sessions.reduce((max, s) => (s.startedAt > max ? s.startedAt : max), sessions[0].startedAt).slice(0, 10)
      : new Date().toISOString().slice(0, 10);

  return (
    <div className="px-2 sm:px-6">
      {!signedIn && <LocalAlert className="my-4" />}
      {/* Android app only (nothing on the website or the iPhone app): its version and the update check, account or not */}
      {!signedIn && <AndroidAppVersionEntry />}
      {signedIn && (
        <>
          <header className="mt-4">
            <h1 className="text-2xl font-black text-slate-900 dark:text-white">{t("profile.hello", { name: name ?? "" })} 👋</h1>
            <nav aria-label={t("profile.sections_label")} className="mt-3 flex flex-wrap gap-2">
              {sections.map((section) => (
                <a
                  className="rounded-full border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 !no-underline hover:border-amber-400 hover:text-amber-700 dark:border-slate-600 dark:text-slate-200 dark:hover:text-amber-300"
                  href={`#${section.id}`}
                  key={section.id}
                >
                  {section.label}
                </a>
              ))}
            </nav>
          </header>

          {/* 1. The account: plan, AI allowances, news e-mails, blocked coaches, the Android app's version */}
          <section className="mt-6 scroll-mt-24" id="compte">
            <h2 className={sectionTitle}>{t("profile.section_account")}</h2>
            {subscription}
            {aiUsage}
            {newsEmail}
            {blockedCoaches}
            <AndroidAppVersionEntry />
          </section>

          {/* 2. What personalises the programs */}
          <section className="mt-8 scroll-mt-24" id="profil-sportif">
            <h2 className={sectionTitle}>{t("profile.section_sport")}</h2>
            <FitnessProfileCard />
          </section>

          {/* 3. Coaches only (its own section, "espace-coach"): the card renders nothing for a member */}
          {coachTools}
        </>
      )}

      {/* 4. Training history: days trained, runs, sessions */}
      <section className="mt-8 scroll-mt-24" id="activite">
        <h2 className={sectionTitle}>{t("profile.section_activity")}</h2>
        <div className="mt-4">
          <WorkoutSessionHeatmap until={until} values={values} />
        </div>
        <ProfileRunsSection />
        <WorkoutSessionList />
        <div className="mt-8 flex justify-center">
          <Button onClick={() => router.push(paths.workout)} size="large">
            {t("profile.new_workout")}
          </Button>
        </div>
      </section>

      {/* 5. Store apps only: the legal pages the website's footer links for a browser */}
      {legalLinks}

      {signedIn && <div className="mt-10">{deleteAccount}</div>}
    </div>
  );
}
