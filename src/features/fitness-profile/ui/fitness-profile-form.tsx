"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "locales/client";

import { DISCIPLINES, FITNESS_LEVELS, GOALS, SEXES, emptyFitnessProfile, type FitnessProfile } from "../model/fitness-profile.schema";
import { getFitnessProfileAction, saveFitnessProfileAction } from "../model/fitness-profile.action";

import { cn } from "@/shared/lib/utils";
import { Link } from "@/components/ui/link";
import { Button } from "@/components/ui/button";

type Status = "loading" | "ready" | "saving" | "saved" | "error";

const numberOrNull = (value: string) => (value.trim() === "" || Number.isNaN(Number(value)) ? null : Number(value));

/** `next`: a page of the site to open once the profile is saved (the one the member signed up from). */
export function FitnessProfileForm({ next = null }: { next?: string | null } = {}) {
  const t = useI18n();
  const router = useRouter();
  const [profile, setProfile] = useState<FitnessProfile>(emptyFitnessProfile);
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    getFitnessProfileAction()
      .then((result) => {
        if (result?.data) setProfile(result.data);
        setStatus(result?.serverError ? "error" : "ready");
      })
      .catch(() => setStatus("error"));
  }, []);

  const update = <K extends keyof FitnessProfile>(key: K, value: FitnessProfile[K]) => {
    setProfile((current) => ({ ...current, [key]: value }));
    setStatus((current) => (current === "saved" || current === "error" ? "ready" : current));
  };

  const toggleDiscipline = (discipline: (typeof DISCIPLINES)[number]) => {
    const selected = profile.disciplines.includes(discipline);
    update("disciplines", selected ? profile.disciplines.filter((d) => d !== discipline) : [...profile.disciplines, discipline]);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatus("saving");
    const result = await saveFitnessProfileAction(profile).catch(() => null);
    if (result?.data) {
      setProfile(result.data);
      setStatus("saved");
      if (next) router.push(next);
      else router.refresh();
    } else {
      setStatus("error");
    }
  };

  const sexLabels = { male: t("fitness_profile.sex_male"), female: t("fitness_profile.sex_female"), other: t("fitness_profile.sex_other") };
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

  const chip = (selected: boolean) =>
    cn(
      "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
      selected
        ? "border-amber-500 bg-amber-500 text-amber-950"
        : "border-slate-300 text-slate-700 hover:border-amber-400 dark:border-slate-600 dark:text-slate-200",
    );
  const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";
  const sectionClass = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-700 dark:bg-slate-800/60";
  const legendClass = "mb-3 text-lg font-bold text-slate-900 dark:text-white";
  const labelClass = "mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300";

  if (status === "loading") {
    return <div className="py-16 text-center text-slate-500">{t("commons.loading")}</div>;
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      {next && (
        <div className="flex justify-end">
          <Link className="text-sm font-semibold text-amber-600 underline dark:text-amber-400" href={next}>
            {t("workout_builder.navigation.continue")}
          </Link>
        </div>
      )}
      {/* The account type is shown, not chosen: a coach plan (or an administrator) makes the account a coach one */}
      <section className={sectionClass}>
        <h2 className={legendClass}>{t("account_type.question")}</h2>
        {profile.accountType === "coach" ? (
          <div className="rounded-xl border-2 border-amber-500 bg-amber-500/10 p-3">
            <p className="font-semibold text-slate-900 dark:text-white">{t("account_type.coach")}</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">{t("account_type.coach_active_hint")}</p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl border-2 border-amber-500 bg-amber-500/10 p-3">
              <p className="font-semibold text-slate-900 dark:text-white">{t("account_type.individual")}</p>
              <p className="text-sm text-slate-600 dark:text-slate-300">{t("account_type.individual_hint")}</p>
            </div>
            <div className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700">
              <p className="text-sm text-slate-600 dark:text-slate-300">{t("account_type.become_coach")}</p>
              <Link
                className="inline-flex min-h-10 flex-none items-center justify-center rounded-full bg-amber-500 px-4 text-sm font-bold text-amber-950 !no-underline hover:bg-amber-400"
                href="/abonnement?tab=coach"
              >
                {t("account_type.become_coach_cta")}
              </Link>
            </div>
          </div>
        )}
      </section>

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t("fitness_profile.level")}</legend>
        <div className="flex flex-wrap gap-2">
          {FITNESS_LEVELS.map((level) => (
            <button className={chip(profile.fitnessLevel === level)} key={level} onClick={() => update("fitnessLevel", level)} type="button">
              {levelLabels[level]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t("fitness_profile.goal")}</legend>
        <div className="flex flex-wrap gap-2">
          {GOALS.map((goal) => (
            <button className={chip(profile.goal === goal)} key={goal} onClick={() => update("goal", goal)} type="button">
              {goalLabels[goal]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t("fitness_profile.disciplines")}</legend>
        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{t("fitness_profile.disciplines_hint")}</p>
        <div className="flex flex-wrap gap-2">
          {DISCIPLINES.map((discipline) => (
            <button
              aria-pressed={profile.disciplines.includes(discipline)}
              className={chip(profile.disciplines.includes(discipline))}
              key={discipline}
              onClick={() => toggleDiscipline(discipline)}
              type="button"
            >
              {disciplineLabels[discipline]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t("fitness_profile.rhythm")}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="weeklyFrequency">
              {t("fitness_profile.weekly_frequency")}
            </label>
            <select
              className={inputClass}
              id="weeklyFrequency"
              onChange={(e) => update("weeklyFrequency", Number(e.target.value))}
              value={profile.weeklyFrequency}
            >
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n} {t("fitness_profile.sessions_per_week")}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="duration">
              {t("fitness_profile.duration")}
            </label>
            <select
              className={inputClass}
              id="duration"
              onChange={(e) => update("duration", Number(e.target.value))}
              value={profile.duration ?? 45}
            >
              {[20, 30, 45, 60, 75, 90].map((n) => (
                <option key={n} value={n}>
                  {n} {t("fitness_profile.minutes")}
                </option>
              ))}
            </select>
          </div>
        </div>
      </fieldset>

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t("fitness_profile.about_you")}</legend>
        <label className="mb-4 flex cursor-pointer items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
          <input
            checked={profile.healthDataConsent}
            className="mt-1 h-4 w-4 accent-amber-500"
            onChange={(e) => update("healthDataConsent", e.target.checked)}
            type="checkbox"
          />
          <span>{t("fitness_profile.consent")}</span>
        </label>

        {profile.healthDataConsent && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <span className={labelClass}>{t("fitness_profile.sex")}</span>
              <div className="flex flex-wrap gap-2">
                {SEXES.map((sex) => (
                  <button className={chip(profile.sex === sex)} key={sex} onClick={() => update("sex", sex)} type="button">
                    {sexLabels[sex]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="birthYear">
                {t("fitness_profile.birth_year")}
              </label>
              <input
                className={inputClass}
                id="birthYear"
                inputMode="numeric"
                max={new Date().getFullYear() - 10}
                min={new Date().getFullYear() - 100}
                onChange={(e) => update("birthYear", numberOrNull(e.target.value))}
                placeholder="1990"
                type="number"
                value={profile.birthYear ?? ""}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="heightCm">
                {t("fitness_profile.height")}
              </label>
              <input
                className={inputClass}
                id="heightCm"
                inputMode="numeric"
                max={250}
                min={100}
                onChange={(e) => update("heightCm", numberOrNull(e.target.value))}
                placeholder="175"
                type="number"
                value={profile.heightCm ?? ""}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="weightKg">
                {t("fitness_profile.weight")}
              </label>
              <input
                className={inputClass}
                id="weightKg"
                inputMode="decimal"
                max={300}
                min={30}
                onChange={(e) => update("weightKg", numberOrNull(e.target.value))}
                placeholder="70"
                step="0.1"
                type="number"
                value={profile.weightKg ?? ""}
              />
            </div>
          </div>
        )}
      </fieldset>

      <div className="flex flex-col items-center gap-3 pb-6">
        <Button disabled={status === "saving"} size="large" type="submit">
          {status === "saving" ? t("commons.loading") : t("fitness_profile.save")}
        </Button>
        {status === "saved" && (
          <>
            <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">{t("fitness_profile.saved")}</p>
            <Link className="font-semibold text-amber-600 underline dark:text-amber-400" href="/programs/generate">
              {t("program_generator.profile_cta")}
            </Link>
          </>
        )}
        {status === "error" && <p className="text-sm font-medium text-red-600 dark:text-red-400">{t("fitness_profile.error")}</p>}
      </div>
    </form>
  );
}
