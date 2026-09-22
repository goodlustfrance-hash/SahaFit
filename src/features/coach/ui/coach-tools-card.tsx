import { getI18n } from "locales/server";

import { CoachLogoCard } from "./coach-logo-card";

import { prisma } from "@/shared/lib/prisma";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { getCoachClients } from "@/features/coach/model/get-coach-clients";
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

  const [t, clients] = await Promise.all([getI18n(), getCoachClients(sessionUser.id)]);

  return (
    <section className="mt-4 space-y-4">
      <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t("coach_tools.title")}</h3>

      <CoachLogoCard initialLogo={user?.coachLogo ?? null} />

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
