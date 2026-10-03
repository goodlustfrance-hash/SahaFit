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
import { LocalAlert } from "@/components/ui/local-alert";
import { Button } from "@/components/ui/button";

interface ProfilePageClientProps {
  /** Server-rendered coach area (logo + clients list), passed in so it can be fetched server-side. */
  coachTools: ReactNode;
  /** Server-rendered list of the coaches the member blocked, to unblock them (nothing when there is none). */
  blockedCoaches: ReactNode;
  /** Server-rendered "Mon abonnement" card. */
  subscription: ReactNode;
  /** Server-rendered account deletion (with what happens to the subscription). */
  deleteAccount: ReactNode;
  /** The member signed in when the server rendered the page, null for a visitor. */
  serverUser: { name: string } | null;
}

export function ProfilePageClient({ coachTools, blockedCoaches, subscription, deleteAccount, serverUser }: ProfilePageClientProps) {
  const router = useRouter();
  const t = useI18n();
  const { data: sessions = [] } = useWorkoutSessions();
  // The server's answer until the browser has its own session: both render the same page, whichever arrives first
  const { data: clientSession, isPending } = useSession();
  const signedIn = isPending ? serverUser !== null : Boolean(clientSession);
  const name = clientSession?.user?.name ?? serverUser?.name;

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
      {signedIn && (
        <div className="mt-4">
          <div>
            <h2 className="text-2xl font-bold">Hello, {name} 👋</h2>
          </div>
          <FitnessProfileCard />
          {subscription}
          {coachTools}
          {blockedCoaches}
        </div>
      )}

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
      {signedIn && deleteAccount}
    </div>
  );
}
