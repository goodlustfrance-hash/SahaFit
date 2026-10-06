import Link from "next/link";
import { BellRing, ChevronRight } from "lucide-react";
import { getI18n } from "locales/server";

import { PendingInvitations } from "./pending-invitations";
import { CoachLogoCard } from "./coach-logo-card";

import { prisma } from "@/shared/lib/prisma";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { countOpenSignalsForCoach } from "@/features/coach-alerts/server/list-signals";
import { getCoachClients } from "@/features/coach/model/get-coach-clients";
import { countStudents } from "@/features/coach/model/coach-seats";
import { PremiumLockCard } from "@/features/billing/ui/premium-lock";
import { getAccess } from "@/features/billing/server/access.server";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/** Coach-only area of the profile page: logo upload and the list of clients following their programs. */
export async function CoachToolsCard() {
  const sessionUser = await serverAuth();
  if (!sessionUser) return null;

  const user = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: { onboardingPreferences: true, coachLogo: true },
  });
  const accountType = parseFitnessProfile(user?.onboardingPreferences).accountType;
  if (accountType !== "coach") return null;

  const [t, clients, openAlerts, access, students, invitations] = await Promise.all([
    getI18n(),
    getCoachClients(sessionUser.id),
    countOpenSignalsForCoach(sessionUser.id).catch(() => 0),
    getAccess(sessionUser.id),
    countStudents(sessionUser.id),
    prisma.programInvitation.findMany({
      where: { coachId: sessionUser.id },
      select: { id: true, email: true, program: { select: { title: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  return (
    <section className="mt-8 scroll-mt-24 space-y-4" id="espace-coach">
      <h2 className="text-xl font-black text-slate-900 dark:text-white">{t("coach_tools.title")}</h2>

      {/* What the AI coach picked up in the students' messages (pain, injuries, motivation, feedback): with a coach plan,
          like the logo and sending programs (the lock card below says so) */}
      {access.coachPlan && (
        <Link
          className="flex min-w-0 items-center gap-3 rounded-2xl border border-amber-300/60 bg-white p-4 transition-colors hover:border-amber-400 dark:border-amber-700/40 dark:bg-white/5"
          href="/coach/alerts"
        >
          <span className="relative flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-amber-400 text-amber-950">
            <BellRing aria-hidden className="h-5 w-5" />
            {openAlerts > 0 && (
              <span className="absolute -end-1.5 -top-1.5 min-w-5 rounded-full bg-red-600 px-1 text-center text-[11px] font-bold leading-5 text-white">
                {openAlerts}
              </span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-slate-900 dark:text-white">{t("coach_alerts.card_title")}</span>
            <span className="block text-sm text-slate-600 dark:text-slate-400">
              {openAlerts > 0 ? t("coach_alerts.card_open", { n: openAlerts }) : t("coach_alerts.card_none")} ·{" "}
              {t("coach_alerts.card_hint")}
            </span>
          </span>
          <ChevronRight aria-hidden className="h-5 w-5 flex-none text-slate-400 rtl:rotate-180" />
        </Link>
      )}

      {/* The logo and sending programs come with a coach plan; the seats used against the plan's limit */}
      {access.coachPlan ? (
        <>
          <p className="rounded-2xl bg-amber-400/10 px-4 py-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
            {access.maxStudents === null
              ? t("billing.current.students_unlimited", { used: students })
              : t("billing.current.students", { used: students, max: access.maxStudents })}
          </p>
          <CoachLogoCard initialLogo={user?.coachLogo ?? null} />
        </>
      ) : (
        <PremiumLockCard feature="coach" />
      )}

      {invitations.length > 0 && (
        <PendingInvitations
          invitations={invitations.map((invitation) => ({ id: invitation.id, email: invitation.email, programTitle: invitation.program.title }))}
        />
      )}

      <div className="rounded-2xl border border-amber-300/60 bg-amber-50 p-4 dark:border-amber-700/40 dark:bg-amber-900/10">
        <h4 className="text-base font-bold text-slate-900 dark:text-white">{t("coach_tools.clients_title")}</h4>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("coach_tools.clients_hint")}</p>
        {clients.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">{t("coach_tools.no_clients")}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {clients.map((client) => (
              <li className="rounded-lg bg-white/70 p-3 text-sm dark:bg-white/5" key={client.id}>
                <p className="font-semibold text-slate-900 dark:text-white">{client.name || client.email}</p>
                <p className="text-slate-600 dark:text-slate-400">{client.email}</p>
                <p className="mt-1 text-xs text-slate-500">{client.programs.join(", ")}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
