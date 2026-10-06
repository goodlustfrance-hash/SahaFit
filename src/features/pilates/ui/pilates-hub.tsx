import Image from "next/image";
import {
  Brain,
  CalendarDays,
  ChevronRight,
  Crosshair,
  Gauge,
  HeartPulse,
  Leaf,
  ListChecks,
  Move,
  PersonStanding,
  Quote,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Users,
  Waves,
  Wind,
} from "lucide-react";
import { getI18n } from "locales/server";

import { PILATES_LEVELS, PILATES_MOVES } from "../model/pilates-moves";
import { PilatesMoveLevels, PilatesVideoGrid } from "./pilates-moves";

import type { LucideIcon } from "lucide-react";
import type { Locale } from "locales/types";
import type { PilatesMoveItem } from "./pilates-moves";

import { prisma } from "@/shared/lib/prisma";
import { PILATES_WORKOUT_HREF } from "@/features/workout-builder/model/pilates-builder";
import { ProgramCard } from "@/features/programs/ui/program-card";
import { getPublicPrograms } from "@/features/programs/actions/get-public-programs.action";
import { hasPremium } from "@/features/billing/server/access.server";
import { serverAuth } from "@/entities/user/model/get-server-session-user";
import { loadExerciseNames } from "@/entities/exercise/lib/exercise-i18n.server";
import { exerciseName, isTranslatedExerciseLocale } from "@/entities/exercise/lib/exercise-i18n";
import { Link } from "@/components/ui/link";

const PRINCIPLES: Array<{ key: "breathing" | "centering" | "control" | "precision" | "concentration" | "flow"; icon: LucideIcon }> = [
  { key: "breathing", icon: Wind },
  { key: "centering", icon: Crosshair },
  { key: "control", icon: Gauge },
  { key: "precision", icon: Sparkles },
  { key: "concentration", icon: Brain },
  { key: "flow", icon: Waves },
];

const BENEFITS: Array<{ key: "posture" | "core" | "back" | "mobility" | "calm" | "sport"; icon: LucideIcon }> = [
  { key: "posture", icon: PersonStanding },
  { key: "core", icon: Target },
  { key: "back", icon: ShieldCheck },
  { key: "mobility", icon: Move },
  { key: "calm", icon: Leaf },
  { key: "sport", icon: Trophy },
];

/**
 * The Pilates page (/pilates): what the method is and what it brings; every mat move with SahaFit's picture, its
 * instructions and, when one was reviewed, its video; the Pilates programs of the catalogue and the custom Pilates workout
 * of the builder; the principles of the method. Moves and programs come from the database
 * (scripts/seed-pilates.ts): a section without content is left out.
 */
export async function PilatesHub({ locale }: { locale: Locale }) {
  const t = await getI18n();
  const user = await serverAuth();
  const slugs = PILATES_MOVES.map((move) => move.slug);
  const [rows, programs, premium, names] = await Promise.all([
    prisma.exercise.findMany({
      where: { slugEn: { in: slugs } },
      select: {
        id: true,
        name: true,
        nameEn: true,
        slugEn: true,
        description: true,
        descriptionEn: true,
        fullVideoUrl: true,
        fullVideoImageUrl: true,
      },
    }),
    getPublicPrograms(),
    hasPremium(user?.id),
    isTranslatedExerciseLocale(locale) ? loadExerciseNames(locale) : Promise.resolve(null),
  ]);

  const bySlug = new Map(rows.map((row) => [row.slugEn as string, row]));
  const moves: PilatesMoveItem[] = PILATES_MOVES.flatMap((move) => {
    const row = bySlug.get(move.slug);
    if (!row) return [];
    return [
      {
        id: row.id,
        level: move.level,
        focus: move.focus,
        name: exerciseName(row, locale, names),
        nameFr: row.name,
        nameEn: row.nameEn,
        description: row.description,
        descriptionEn: row.descriptionEn,
        fullVideoUrl: row.fullVideoUrl,
        fullVideoImageUrl: row.fullVideoImageUrl,
      },
    ];
  });
  const withVideo = moves.filter((move) => move.fullVideoUrl);
  const groups = PILATES_LEVELS.map((level) => ({ level, moves: moves.filter((move) => move.level === level) })).filter(
    (group) => group.moves.length > 0,
  );
  const pilatesPrograms = programs.filter((program) => program.category === "pilates");
  const generateHref = "/programs/generate?discipline=pilates";

  const nav = [
    { href: "#about", label: t("pilates.nav.about") },
    withVideo.length > 0 && { href: "#videos", label: t("pilates.nav.videos") },
    moves.length > 0 && { href: "#moves", label: t("pilates.nav.moves") },
    { href: "#programs", label: t("pilates.nav.programs") },
    { href: "#principles", label: t("pilates.nav.principles") },
  ].filter((item): item is { href: string; label: string } => Boolean(item));

  const sectionTitle = "text-xl font-black text-slate-900 dark:text-white sm:text-2xl";
  const sectionHint = "mt-1 text-sm text-slate-600 dark:text-slate-300";
  const aboutText = "text-[15px] leading-relaxed text-slate-700 dark:text-slate-200";

  return (
    <main className="flex flex-col bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
      {/* Hero: SahaFit's Pilates picture. On phones it stands above the text, in full; from tablets on, the text sits on
          it, dark from the start side, and the picture is mirrored so the face is on the free side (as is in RTL) */}
      <header className="relative isolate overflow-hidden bg-[#0c0a09]">
        <div className="relative aspect-[16/9] w-full sm:absolute sm:inset-0 sm:-z-10 sm:aspect-auto">
          <Image
            alt=""
            className="object-cover object-center sm:-scale-x-100 sm:rtl:scale-x-100"
            fill
            priority
            sizes="(min-width: 1024px) 1100px, 100vw"
            src="/images/pilates/cover.webp"
          />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0c0a09] to-transparent sm:hidden" />
        </div>
        <div className="absolute inset-0 -z-10 hidden bg-gradient-to-r from-[#0c0a09]/90 via-[#1c1917]/60 to-transparent sm:block rtl:bg-gradient-to-l" />
        <div className="max-w-2xl px-6 pb-6 text-white sm:p-10">
          <span className="inline-block rounded-full bg-amber-400 px-3 py-1 text-xs font-black uppercase tracking-wide text-amber-950">{t("pilates.badge")}</span>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">{t("pilates.title")}</h1>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-white/90">{t("pilates.subtitle")}</p>
          <ul className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
            {moves.length > 0 && (
              <li className="rounded-full bg-white/15 px-3 py-1 ring-1 ring-white/25 backdrop-blur">{t("pilates.stats.moves", { count: moves.length })}</li>
            )}
            {withVideo.length > 0 && (
              <li className="rounded-full bg-white/15 px-3 py-1 ring-1 ring-white/25 backdrop-blur">{t("pilates.stats.videos", { count: withVideo.length })}</li>
            )}
            <li className="rounded-full bg-white/15 px-3 py-1 ring-1 ring-white/25 backdrop-blur">{t("pilates.stats.levels")}</li>
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-5 text-base font-black text-amber-950 !no-underline shadow-lg shadow-amber-500/30 transition focus-visible:outline-white active:scale-[0.98] rtl:bg-gradient-to-l"
              href={PILATES_WORKOUT_HREF}
            >
              <ListChecks aria-hidden className="h-5 w-5" />
              {t("pilates.builder_cta_title")}
            </Link>
            <a
              className="inline-flex min-h-12 items-center gap-2 rounded-2xl border border-white/30 bg-white/10 px-4 text-sm font-bold text-white !no-underline backdrop-blur transition hover:bg-white/20"
              href="#programs"
            >
              {t("pilates.cta_programs")}
            </a>
          </div>
        </div>
      </header>

      <div className="space-y-10 p-4 sm:p-6">
        <nav aria-label={t("pilates.nav_label")}>
          <ul className="flex flex-wrap gap-2">
            {nav.map((item) => (
              <li key={item.href}>
                <a
                  className="inline-flex min-h-11 items-center rounded-full border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 !no-underline transition-colors hover:border-amber-400 dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-200"
                  href={item.href}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <section aria-labelledby="pilates-about-title" className="scroll-mt-24 space-y-4" id="about">
          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <div className="space-y-3">
              <h2 className={sectionTitle} id="pilates-about-title">
                {t("pilates.about_title")}
              </h2>
              <p className={aboutText}>{t("pilates.about_origin")}</p>
              <p className={aboutText}>{t("pilates.about_method")}</p>
              <p className={aboutText}>{t("pilates.about_sport")}</p>
              {/* !block: the page sits in a daisyUI .card, whose figures are flex rows */}
              <figure className="relative mt-2 !block overflow-hidden rounded-2xl border border-amber-300/70 bg-gradient-to-br from-amber-50 to-white p-4 ps-12 dark:border-amber-400/30 dark:from-amber-400/10 dark:to-slate-800/60">
                <Quote aria-hidden className="absolute start-4 top-4 h-5 w-5 text-amber-500 rtl:-scale-x-100" />
                <blockquote className="text-base font-semibold leading-relaxed text-slate-900 dark:text-white">{t("pilates.about_quote")}</blockquote>
                <figcaption className="mt-2 text-sm font-bold text-amber-700 dark:text-amber-300">— {t("pilates.about_quote_author")}</figcaption>
              </figure>
            </div>

            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">{t("pilates.benefits_title")}</h3>
              {/* Two columns on tablets; one beside the text on wide screens, where two would be too narrow */}
              <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {BENEFITS.map(({ key, icon: Icon }) => (
                  <li className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60" key={key}>
                    <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
                      <Icon aria-hidden className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-bold text-slate-900 dark:text-white">{t(`pilates.benefits.${key}.title`)}</span>
                      <span className="mt-0.5 block text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t(`pilates.benefits.${key}.text`)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {[
              { icon: Users, title: t("pilates.for_whom_title"), text: t("pilates.for_whom_text") },
              { icon: CalendarDays, title: t("pilates.how_often_title"), text: t("pilates.how_often_text") },
            ].map(({ icon: Icon, title, text }) => (
              <div className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60" key={title}>
                <Icon aria-hidden className="mt-0.5 h-5 w-5 flex-none text-amber-600 dark:text-amber-400" />
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 dark:text-white">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{text}</p>
                </div>
              </div>
            ))}
          </div>

          {/* The custom Pilates workout of the builder: level, zones, moves in the order of a class */}
          <Link
            className="group relative isolate flex items-center gap-4 overflow-hidden rounded-3xl bg-gradient-to-r from-[#1c1917] to-[#3b2a12] p-5 text-white !no-underline shadow-lg transition hover:shadow-xl focus-visible:outline-slate-900 rtl:bg-gradient-to-l dark:focus-visible:outline-amber-400"
            href={PILATES_WORKOUT_HREF}
          >
            <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-amber-950 shadow-lg shadow-amber-500/30">
              <ListChecks aria-hidden className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-black">{t("pilates.builder_cta_title")}</span>
              <span className="mt-0.5 block text-sm leading-snug text-white/80">{t("pilates.builder_cta_text")}</span>
            </span>
            <ChevronRight aria-hidden className="h-6 w-6 flex-none text-amber-300 transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
          </Link>
        </section>

        {withVideo.length > 0 && (
          <section aria-labelledby="pilates-videos-title" className="scroll-mt-24 space-y-4" id="videos">
            <div>
              <h2 className={sectionTitle} id="pilates-videos-title">
                {t("pilates.videos_title")}
              </h2>
              <p className={sectionHint}>{t("pilates.videos_hint")}</p>
            </div>
            <PilatesVideoGrid moves={withVideo} />
          </section>
        )}

        {moves.length > 0 && (
          <section aria-labelledby="pilates-moves-title" className="scroll-mt-24 space-y-4" id="moves">
            <div>
              <h2 className={sectionTitle} id="pilates-moves-title">
                {t("pilates.moves_title")}
              </h2>
              <p className={sectionHint}>{t("pilates.moves_hint")}</p>
            </div>
            <PilatesMoveLevels groups={groups} />
          </section>
        )}

        <section aria-labelledby="pilates-programs-title" className="scroll-mt-24 space-y-4" id="programs">
          <div>
            <h2 className={sectionTitle} id="pilates-programs-title">
              {t("pilates.programs_title")}
            </h2>
            <p className={sectionHint}>{pilatesPrograms.length > 0 ? t("pilates.programs_hint") : t("pilates.programs_soon")}</p>
          </div>
          {pilatesPrograms.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3" role="list">
              {pilatesPrograms.map((program) => (
                <article key={program.id} role="listitem">
                  <ProgramCard locale={locale} locked={!premium && program.level !== "BEGINNER"} program={program} size="medium" />
                </article>
              ))}
            </div>
          )}
          <Link
            className="group flex items-center gap-4 rounded-2xl border-2 border-amber-500/60 bg-amber-500/10 p-4 !no-underline transition-colors hover:bg-amber-500/20"
            href={generateHref}
          >
            <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-amber-500 text-amber-950">
              <Sparkles aria-hidden className="h-6 w-6" />
            </span>
            <span className="flex-1 font-bold text-slate-900 dark:text-white">{t("pilates.cta_generate")}</span>
            <ChevronRight aria-hidden className="h-5 w-5 flex-none text-amber-600 rtl:rotate-180 dark:text-amber-400" />
          </Link>
        </section>

        <section aria-labelledby="pilates-principles-title" className="scroll-mt-24 space-y-4" id="principles">
          <div>
            <h2 className={sectionTitle} id="pilates-principles-title">
              {t("pilates.principles_title")}
            </h2>
            <p className={sectionHint}>{t("pilates.principles_hint")}</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PRINCIPLES.map(({ key, icon: Icon }) => (
              <li className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60" key={key}>
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-amber-950">
                  <Icon aria-hidden className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-bold text-slate-900 dark:text-white">{t(`pilates.principles.${key}.title`)}</span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t(`pilates.principles.${key}.text`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
            <h2 className="font-bold text-slate-900 dark:text-white">{t("pilates.equipment_title")}</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t("pilates.equipment_text")}</p>
          </div>
          <p
            className="flex gap-3 rounded-2xl border border-amber-400/60 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100"
            role="note"
          >
            <HeartPulse aria-hidden className="mt-0.5 h-5 w-5 flex-none text-amber-600 dark:text-amber-400" />
            {t("pilates.safety")}
          </p>
        </div>
      </div>
    </main>
  );
}
