import { Ban } from "lucide-react";
import { getI18n } from "locales/server";

import { blockedCoachesOf } from "../model/coach-blocks";
import { UnblockCoachButton } from "./unblock-coach-button";

import { prisma } from "@/shared/lib/prisma";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/** Profile: the coaches this member blocked, each with a way to unblock (nothing when there is none). */
export async function BlockedCoachesCard() {
  const user = await serverAuth();
  if (!user) return null;
  const coaches = await blockedCoachesOf(prisma, user.id);
  if (coaches.length === 0) return null;
  const t = await getI18n();

  return (
    <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-white/5">
      <h3 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
        <Ban aria-hidden className="h-4 w-4 text-slate-500" />
        {t("coach_tools.blocked_title")}
      </h3>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t("coach_tools.blocked_hint")}</p>
      <ul className="mt-2 divide-y divide-slate-200 dark:divide-white/10">
        {coaches.map((coach) => (
          <li className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2" key={coach.coachId}>
            <span className="min-w-0 truncate font-semibold text-slate-800 dark:text-slate-100">{coach.name}</span>
            <UnblockCoachButton coachId={coach.coachId} coachName={coach.name} />
          </li>
        ))}
      </ul>
    </section>
  );
}
