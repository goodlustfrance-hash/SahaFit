"use client";

import { useEffect, useState } from "react";
import { useI18n } from "locales/client";


import { isFitnessProfileComplete, type FitnessProfile } from "../model/fitness-profile.schema";
import { getFitnessProfileAction } from "../model/fitness-profile.action";

import { Link } from "@/components/ui/link";

/** Summary of the training profile shown on the profile page, with a link to complete or edit it. */
export function FitnessProfileCard() {
  const t = useI18n();
  const [profile, setProfile] = useState<FitnessProfile | null>(null);

  useEffect(() => {
    getFitnessProfileAction().then((result) => setProfile(result?.data ?? null));
  }, []);

  if (!profile) return null;

  const complete = isFitnessProfileComplete(profile);
  const levelLabels = {
    beginner: t("fitness_profile.level_beginner"),
    intermediate: t("fitness_profile.level_intermediate"),
    advanced: t("fitness_profile.level_advanced"),
  };
  const goalLabels = {
    lose_weight: t("fitness_profile.goal_lose_weight"),
    build_muscle: t("fitness_profile.goal_build_muscle"),
    get_stronger: t("fitness_profile.goal_get_stronger"),
    improve_endurance: t("fitness_profile.goal_improve_endurance"),
    stay_fit: t("fitness_profile.goal_stay_fit"),
    competition: t("fitness_profile.goal_competition"),
  };
  const disciplineLabels = {
    fitness: t("fitness_profile.discipline_fitness"),
    boxing: t("fitness_profile.discipline_boxing"),
    mma: t("fitness_profile.discipline_mma"),
    muay_thai: t("fitness_profile.discipline_muay_thai"),
    grappling: t("fitness_profile.discipline_grappling"),
    pilates: t("fitness_profile.discipline_pilates"),
  };

  const tags = [
    profile.fitnessLevel && levelLabels[profile.fitnessLevel],
    profile.goal && goalLabels[profile.goal],
    ...profile.disciplines.map((d) => disciplineLabels[d]),
    `${profile.weeklyFrequency} ${t("fitness_profile.sessions_per_week")}`,
  ].filter(Boolean) as string[];

  return (
    <section className="mt-4 rounded-2xl border border-amber-300/60 bg-amber-50 p-4 dark:border-amber-700/40 dark:bg-amber-900/10">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t("fitness_profile.card_title")}</h3>
        <Link className="shrink-0 text-sm font-semibold text-amber-700 underline dark:text-amber-400" href="/onboarding">
          {complete ? t("fitness_profile.card_edit") : t("fitness_profile.card_complete")}
        </Link>
      </div>
      {complete ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <span className="rounded-full bg-amber-500/15 px-3 py-1 text-sm font-medium text-amber-800 dark:text-amber-300" key={tag}>
              {tag}
            </span>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{t("fitness_profile.card_empty")}</p>
      )}
    </section>
  );
}
