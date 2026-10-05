"use client";

import { Lock } from "lucide-react";
import { useI18n } from "locales/client";

import { Link } from "@/components/ui/link";

/** Where "Créer mon exercice" would be, for an owner without a coach plan. */
export function CoachExerciseLock() {
  const t = useI18n();
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-slate-300 p-3 text-sm sm:flex-row sm:items-center sm:justify-between dark:border-slate-600">
      <p className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
        <Lock aria-hidden className="mt-0.5 h-4 w-4 flex-none text-amber-500" />
        {t("coach_exercises.locked")}
      </p>
      <Link className="flex-none font-bold text-amber-700 dark:text-amber-300" href="/abonnement?tab=coach">
        {t("coach_exercises.locked_cta")}
      </Link>
    </div>
  );
}

/** "Mon exercice" next to a coach's own exercise in the picker. */
export function CoachExerciseBadge() {
  const t = useI18n();
  return <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">{t("coach_exercises.mine")}</span>;
}
