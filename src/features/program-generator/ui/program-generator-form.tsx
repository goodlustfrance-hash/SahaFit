"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Sparkles } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { EQUIPMENT_TIERS } from "../model/generator-templates";
import { generateProgramAction } from "../model/generate-program.action";
import {
  GENERATOR_DISCIPLINES,
  GENERATOR_DURATIONS,
  GENERATOR_GOALS,
  GENERATOR_LEVELS,
  GENERATOR_WEEKS,
  MAX_GENERATOR_GOALS,
  exerciseCountFor,
  type GeneratorGoal,
  type GeneratorInput,
} from "../model/build-program-plan";

import { cn } from "@/shared/lib/utils";
import { objectionableCodeOf, objectionableMessage, type ObjectionableCode } from "@/features/coach/model/objectionable-text-messages";
import { PremiumBadge, PremiumDialog } from "@/features/billing/ui/premium-lock";
import { Button } from "@/components/ui/button";

interface ProgramGeneratorFormProps {
  initial: GeneratorInput;
  isCoach: boolean;
  /** Premium (or trial, coach plan, admin): every level; otherwise the beginner level only, as in the catalogue */
  premium: boolean;
}

export function ProgramGeneratorForm({ initial, isCoach, premium }: ProgramGeneratorFormProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const router = useRouter();
  const [input, setInput] = useState<GeneratorInput>(initial);
  // A refusal of the word filter is shown with its own sentence (the title or the coach's name)
  const [status, setStatus] = useState<"ready" | "saving" | "error" | "limit" | ObjectionableCode>("ready");
  const refusal = objectionableCodeOf(status);
  const [paywall, setPaywall] = useState(false);

  const update = <K extends keyof GeneratorInput>(key: K, value: GeneratorInput[K]) => {
    setInput((current) => ({ ...current, [key]: value }));
    setStatus("ready");
  };

  // Several goals: a tap adds or removes one, at least one stays, at most three
  const toggleGoal = (goal: GeneratorGoal) => {
    const chosen = input.goals.includes(goal) ? input.goals.filter((g) => g !== goal) : [...input.goals, goal];
    if (chosen.length === 0 || chosen.length > MAX_GENERATOR_GOALS) return;
    update("goals", chosen);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!premium && input.level !== "beginner") {
      setPaywall(true);
      return;
    }
    setStatus("saving");
    const result = await generateProgramAction({ ...input, title: input.title?.trim() || undefined }).catch(() => null);
    if (result?.data) {
      router.push(`/programs/${result.data.slug}`);
      return;
    }
    if (result?.serverError === "PREMIUM_REQUIRED") {
      setStatus("ready");
      setPaywall(true);
      return;
    }
    setStatus(objectionableCodeOf(result?.serverError) ?? (result?.serverError === "TOO_MANY_PROGRAMS" ? "limit" : "error"));
  };

  const disciplineLabels = {
    fitness: t("fitness_profile.discipline_fitness"),
    boxing: t("fitness_profile.discipline_boxing"),
    mma: t("fitness_profile.discipline_mma"),
    muay_thai: t("fitness_profile.discipline_muay_thai"),
    grappling: t("fitness_profile.discipline_grappling"),
    pilates: t("fitness_profile.discipline_pilates"),
  };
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
  const equipmentLabels = {
    bodyweight: { label: t("program_generator.equipment_bodyweight"), hint: t("program_generator.equipment_bodyweight_hint") },
    home: { label: t("program_generator.equipment_home"), hint: t("program_generator.equipment_home_hint") },
    gym: { label: t("program_generator.equipment_gym"), hint: t("program_generator.equipment_gym_hint") },
    trx: { label: t("program_generator_trx.label"), hint: t("program_generator_trx.hint") },
  };

  const chip = (selected: boolean) =>
    cn(
      "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
      selected
        ? "border-amber-500 bg-amber-500 text-amber-950"
        : "border-slate-300 text-slate-700 hover:border-amber-400 dark:border-slate-600 dark:text-slate-200",
    );
  const sectionClass = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-700 dark:bg-slate-800/60";
  const legendClass = "mb-3 text-lg font-bold text-slate-900 dark:text-white";

  const totalSessions = input.weeks * input.sessionsPerWeek;

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t("program_generator.discipline")}</legend>
        <div className="flex flex-wrap gap-2">
          {GENERATOR_DISCIPLINES.map((value) => (
            <button
              aria-pressed={input.discipline === value}
              className={chip(input.discipline === value)}
              key={value}
              // Pilates ignores the equipment (equipmentFor): the choice is kept for the other disciplines
              onClick={() => update("discipline", value)}
              type="button"
            >
              {disciplineLabels[value]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t("fitness_profile.level")}</legend>
        <div className="flex flex-wrap gap-2">
          {GENERATOR_LEVELS.map((value) => (
            <button
              aria-pressed={input.level === value}
              className={chip(input.level === value)}
              key={value}
              onClick={() => update("level", value)}
              type="button"
            >
              {levelLabels[value]}
              {/* The levels above beginner come with Premium, as in the catalogue */}
              {!premium && value !== "beginner" && <PremiumBadge className="ms-1.5" />}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t("program_generator.goals_title")}</legend>
        <p className="-mt-1 mb-3 text-sm text-slate-500 dark:text-slate-400" id="goals-hint">
          {t("program_generator.goals_hint")}
        </p>
        <div aria-describedby="goals-hint" className="flex flex-wrap gap-2">
          {GENERATOR_GOALS.map((value) => {
            const selected = input.goals.includes(value);
            const full = !selected && input.goals.length >= MAX_GENERATOR_GOALS;
            return (
              <button
                aria-pressed={selected}
                className={cn(chip(selected), "inline-flex items-center gap-1.5", full && "cursor-not-allowed opacity-40")}
                disabled={full}
                key={value}
                onClick={() => toggleGoal(value)}
                type="button"
              >
                {selected && <Check aria-hidden className="h-4 w-4" />}
                {goalLabels[value]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t("program_generator.equipment")}</legend>
        {input.discipline === "pilates" ? (
          <p className="rounded-xl border-2 border-amber-500 bg-amber-500/10 p-3 text-sm text-slate-700 dark:text-slate-200">
            {t("program_generator.equipment_pilates_hint")}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {EQUIPMENT_TIERS.map((value) => (
              <button
                aria-pressed={input.equipment === value}
                className={cn(
                  "flex flex-col gap-1 rounded-xl border-2 p-3 text-left transition-colors",
                  input.equipment === value
                    ? "border-amber-500 bg-amber-500/10"
                    : "border-slate-300 hover:border-amber-400 dark:border-slate-600",
                )}
                key={value}
                onClick={() => update("equipment", value)}
                type="button"
              >
                <span className="font-semibold text-slate-900 dark:text-white">{equipmentLabels[value].label}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{equipmentLabels[value].hint}</span>
              </button>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t("fitness_profile.rhythm")}</legend>
        <div className="space-y-4">
          <div>
            <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
              {t("fitness_profile.weekly_frequency")}
            </span>
            <div className="flex flex-wrap gap-2">
              {[2, 3, 4, 5, 6].map((value) => (
                <button
                  aria-pressed={input.sessionsPerWeek === value}
                  className={chip(input.sessionsPerWeek === value)}
                  key={value}
                  onClick={() => update("sessionsPerWeek", value)}
                  type="button"
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">{t("fitness_profile.duration")}</span>
            <div className="flex flex-wrap gap-2">
              {GENERATOR_DURATIONS.map((value) => (
                <button
                  aria-pressed={input.sessionMinutes === value}
                  className={chip(input.sessionMinutes === value)}
                  key={value}
                  onClick={() => update("sessionMinutes", value)}
                  type="button"
                >
                  {value} {t("fitness_profile.minutes")}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
              {t("program_generator.program_length")}
            </span>
            <div className="flex flex-wrap gap-2">
              {GENERATOR_WEEKS.map((value) => (
                <button
                  aria-pressed={input.weeks === value}
                  className={chip(input.weeks === value)}
                  key={value}
                  onClick={() => update("weeks", value)}
                  type="button"
                >
                  {value} {t("program_generator.weeks")}
                </button>
              ))}
            </div>
          </div>
        </div>
      </fieldset>

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{isCoach ? t("program_generator.title_label_coach") : t("program_generator.title_label")}</legend>
        <input
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
          maxLength={60}
          onChange={(e) => update("title", e.target.value)}
          placeholder={isCoach ? t("program_generator.title_placeholder_coach") : t("program_generator.title_placeholder")}
          type="text"
          value={input.title ?? ""}
        />
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t("program_generator.title_hint")}</p>
      </fieldset>

      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex flex-col items-center gap-2 rounded-2xl border border-amber-500/40 bg-white/95 p-4 shadow-lg backdrop-blur lg:bottom-4 dark:bg-slate-900/95">
        <p className="text-center text-sm text-slate-600 dark:text-slate-300">
          {t("program_generator.summary", { sessions: totalSessions, exercises: exerciseCountFor(input.sessionMinutes) })}
        </p>
        <Button className="w-full sm:w-auto" disabled={status === "saving"} size="large" type="submit">
          <Sparkles className="mr-2 h-5 w-5" />
          {status === "saving" ? t("program_generator.generating") : t("program_generator.generate")}
        </Button>
        {status === "error" && <p className="text-sm font-medium text-red-600 dark:text-red-400">{t("program_generator.error")}</p>}
        {status === "limit" && <p className="text-sm font-medium text-red-600 dark:text-red-400">{t("program_generator.limit")}</p>}
        {refusal && (
          <p className="text-center text-sm font-medium text-red-600 dark:text-red-400" role="alert">
            {objectionableMessage(refusal, locale)}
          </p>
        )}
      </div>
      <PremiumDialog feature="programs" onOpenChange={setPaywall} open={paywall} />
    </form>
  );
}
