import Image from "next/image";
import { ChevronRight, Sparkles, Timer, Zap } from "lucide-react";
import { getI18n } from "locales/server";

import { CombatTechniqueList } from "./combat-technique-list";

import type { Locale } from "locales/types";


import { prisma } from "@/shared/lib/prisma";
import { drillRefsForDiscipline } from "@/features/program-generator/model/generator-templates";
import { hiitHref } from "@/features/hiit/hiit-paths";
import { loadExerciseNames } from "@/entities/exercise/lib/exercise-i18n.server";
import { exerciseName, isTranslatedExerciseLocale } from "@/entities/exercise/lib/exercise-i18n";
import { Link } from "@/components/ui/link";

const DISCIPLINES = ["boxing", "muay_thai", "mma", "grappling"] as const;
type Discipline = (typeof DISCIPLINES)[number];

const IMAGE_BASE = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises";
const COVERS: Record<Discipline, string> = {
  boxing: `${IMAGE_BASE}/Heavy_Bag_Thrust/0.jpg`,
  muay_thai: `${IMAGE_BASE}/Rope_Jumping/0.jpg`,
  mma: `${IMAGE_BASE}/One-Arm_Kettlebell_Swings/0.jpg`,
  grappling: `${IMAGE_BASE}/Pullups/0.jpg`,
};

export async function CombatHub({ locale }: { locale: Locale }) {
  const t = await getI18n();

  // Technique drills of every discipline, in the order of the training sessions
  const refsByDiscipline = Object.fromEntries(DISCIPLINES.map((d) => [d, drillRefsForDiscipline(d)])) as Record<Discipline, string[]>;
  const allRefs = [...new Set(Object.values(refsByDiscipline).flat())];
  const exercises = await prisma.exercise.findMany({
    where: { slugEn: { in: allRefs } },
    select: { id: true, name: true, nameEn: true, slugEn: true, description: true, descriptionEn: true, fullVideoUrl: true, fullVideoImageUrl: true },
  });
  const bySlug = new Map(exercises.map((e) => [e.slugEn as string, e]));
  const names = isTranslatedExerciseLocale(locale) ? await loadExerciseNames(locale) : null;

  const labels: Record<Discipline, string> = {
    boxing: t("fitness_profile.discipline_boxing"),
    muay_thai: t("fitness_profile.discipline_muay_thai"),
    mma: t("fitness_profile.discipline_mma"),
    grappling: t("fitness_profile.discipline_grappling"),
  };

  return (
    <main className="flex flex-col bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
      <header className="relative overflow-hidden bg-gradient-to-br from-[#b45309] via-[#f59e0b] to-[#fbbf24] p-6 text-white sm:p-8">
        <h1 className="mb-2 text-2xl font-bold tracking-tight sm:text-3xl">{t("combat.title")}</h1>
        <p className="max-w-lg text-base leading-relaxed text-white/90">{t("combat.subtitle")}</p>
      </header>

      <section className="space-y-6 p-4 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            className="group flex items-center gap-4 rounded-2xl border-2 border-amber-500/60 bg-amber-500/10 p-4 !no-underline transition-colors hover:bg-amber-500/20"
            href="/tools/bag-rounds"
          >
            <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-amber-500 text-amber-950">
              <Timer className="h-6 w-6" />
            </span>
            <span className="flex-1">
              <span className="block font-bold text-slate-900 dark:text-white">{t("combat.guided_rounds")}</span>
              <span className="block text-sm text-slate-600 dark:text-slate-300">{t("combat.guided_rounds_hint")}</span>
            </span>
            <ChevronRight aria-hidden className="h-5 w-5 flex-none text-amber-600 rtl:rotate-180 dark:text-amber-400" />
          </Link>
          {/* Conditioning: Tabata and intervals, the cardio side of combat training */}
          <Link
            className="group flex items-center gap-4 rounded-2xl border-2 border-amber-500/60 bg-amber-500/10 p-4 !no-underline transition-colors hover:bg-amber-500/20"
            href={hiitHref(locale)}
          >
            <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-amber-500 text-amber-950">
              <Zap aria-hidden className="h-6 w-6" />
            </span>
            <span className="flex-1">
              <span className="block font-bold text-slate-900 dark:text-white">{t("hiit.combat_card_title")}</span>
              <span className="block text-sm text-slate-600 dark:text-slate-300">{t("hiit.combat_card_hint")}</span>
            </span>
            <ChevronRight aria-hidden className="h-5 w-5 flex-none text-amber-600 rtl:rotate-180 dark:text-amber-400" />
          </Link>
          <Link
            className="group flex items-center gap-4 rounded-2xl border-2 border-slate-300 p-4 !no-underline transition-colors hover:border-amber-400 dark:border-slate-600 sm:col-span-2"
            href="/programs/generate"
          >
            <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-slate-800 text-amber-400 dark:bg-slate-700">
              <Sparkles className="h-6 w-6" />
            </span>
            <span className="flex-1 font-bold text-slate-900 dark:text-white">{t("combat.generate")}</span>
            <ChevronRight aria-hidden className="h-5 w-5 flex-none text-amber-600 rtl:rotate-180 dark:text-amber-400" />
          </Link>
        </div>

        {/* Two disciplines side by side on a computer */}
        <div className="space-y-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
          {DISCIPLINES.map((discipline) => {
            const drills = refsByDiscipline[discipline].map((ref) => bySlug.get(ref)).filter((e): e is NonNullable<typeof e> => Boolean(e));
            return (
              <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/60" key={discipline}>
                <div className="relative h-28">
                  <Image alt="" className="object-cover opacity-40" fill sizes="(max-width: 768px) 100vw, (max-width: 1024px) 768px, 700px" src={COVERS[discipline]} />
                  <div className="absolute inset-0 bg-gradient-to-r from-black/70 to-transparent" />
                  <div className="absolute inset-0 flex items-end justify-between p-4">
                    <div>
                      <h2 className="text-2xl font-black text-white">{labels[discipline]}</h2>
                      <p className="text-sm text-amber-200">{t("combat.techniques_count", { count: drills.length })}</p>
                    </div>
                    <Link className="rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-amber-950 !no-underline" href={`/programs#${discipline}`}>
                      {t("combat.see_programs")}
                    </Link>
                  </div>
                </div>
                <CombatTechniqueList
                  drills={drills.map((e) => ({
                    id: e.id,
                    name: exerciseName(e, locale, names),
                    nameEn: e.nameEn,
                    nameFr: e.name,
                    description: e.description,
                    descriptionEn: e.descriptionEn,
                    fullVideoUrl: e.fullVideoUrl,
                    fullVideoImageUrl: e.fullVideoImageUrl,
                  }))}
                />
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
