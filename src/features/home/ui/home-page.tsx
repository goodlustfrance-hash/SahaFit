import Image from "next/image";
import {
  Activity,
  BarChart3,
  Calculator,
  ChefHat,
  ChevronRight,
  Dumbbell,
  Footprints,
  Grid,
  PersonStanding,
  PlayCircle,
  Share2,
  Sparkles,
  Swords,
  Target,
  Trophy,
  User,
  Zap,
} from "lucide-react";
import { getI18n } from "locales/server";

import { dailyChallenge } from "../lib/daily-challenge";
import { WeekProgressCard } from "./week-progress-card";
import { HomeGreeting } from "./home-greeting";

import type { LucideIcon } from "lucide-react";

import { cn } from "@/shared/lib/utils";
import { hiitHref, hiitVideosHref } from "@/features/hiit/hiit-paths";
import { Link } from "@/components/ui/link";

/** Photo of each tile: public/images/home/<key>.webp, 640×800 (the 4:5 ratio of the tile). */
const tilePhoto = (key: ServiceTile["key"]) => `/images/home/${key}.webp`;

interface ServiceTile {
  key: "builder" | "ai_coach" | "pilates" | "hiit" | "videos" | "fridge" | "running" | "combat" | "programs" | "tools" | "stats";
  href: string;
  icon: LucideIcon;
  /** Background of the tile, seen under the photo while it loads. */
  gradient: string;
  isNew?: boolean;
}

/**
 * The home page (/): a premium, playful entry to every service. A dark hero with the mascot and the main action (build
 * a workout), the week as a game (ring, days, streak), a challenge of the day, then every module as a photo tile.
 */
export async function HomePage({ locale }: { locale: string }) {
  const t = await getI18n();
  const challenge = dailyChallenge(new Date(), locale);

  const tiles: ServiceTile[] = [
    { key: "builder", href: `/${locale}/seance`, icon: Dumbbell, gradient: "from-amber-500 to-orange-600" },
    { key: "ai_coach", href: `/${locale}/ai-coach`, icon: Sparkles, gradient: "from-[#1c1917] via-[#451a03] to-amber-500", isNew: true },
    { key: "pilates", href: `/${locale}/pilates`, icon: PersonStanding, gradient: "from-amber-300 to-teal-800", isNew: true },
    { key: "hiit", href: hiitHref(locale), icon: Zap, gradient: "from-orange-500 to-rose-600", isNew: true },
    { key: "videos", href: hiitVideosHref(locale), icon: PlayCircle, gradient: "from-rose-500 to-fuchsia-600", isNew: true },
    { key: "fridge", href: `/${locale}/tools/chef-ia`, icon: ChefHat, gradient: "from-emerald-500 to-amber-600", isNew: true },
    { key: "running", href: `/${locale}/running`, icon: Footprints, gradient: "from-emerald-500 to-teal-700" },
    { key: "combat", href: `/${locale}/combat`, icon: Swords, gradient: "from-red-600 to-slate-900" },
    { key: "programs", href: `/${locale}/programs`, icon: Grid, gradient: "from-sky-500 to-indigo-700" },
    { key: "tools", href: `/${locale}/tools`, icon: Calculator, gradient: "from-violet-500 to-purple-800" },
    { key: "stats", href: `/${locale}/statistics`, icon: BarChart3, gradient: "from-cyan-500 to-blue-800" },
  ];

  const tileText: Record<ServiceTile["key"], { title: string; text: string }> = {
    builder: { title: t("home.services.builder.title"), text: t("home.services.builder.text") },
    ai_coach: { title: t("home.services.ai_coach.title"), text: t("home.services.ai_coach.text") },
    pilates: { title: t("home.services.pilates.title"), text: t("home.services.pilates.text") },
    hiit: { title: t("home.services.hiit.title"), text: t("home.services.hiit.text") },
    videos: { title: t("home.services.videos.title"), text: t("home.services.videos.text") },
    fridge: { title: t("fridge.home_tile_title"), text: t("fridge.home_tile_text") },
    running: { title: t("home.services.running.title"), text: t("home.services.running.text") },
    combat: { title: t("home.services.combat.title"), text: t("home.services.combat.text") },
    programs: { title: t("home.services.programs.title"), text: t("home.services.programs.text") },
    tools: { title: t("home.services.tools.title"), text: t("home.services.tools.text") },
    stats: { title: t("home.services.stats.title"), text: t("home.services.stats.text") },
  };

  const challengeText: Record<typeof challenge.key, { title: string; text: string }> = {
    tabata: { title: t("home.challenges.tabata.title"), text: t("home.challenges.tabata.text") },
    express_video: { title: t("home.challenges.express_video.title"), text: t("home.challenges.express_video.text") },
    run: { title: t("home.challenges.run.title"), text: t("home.challenges.run.text") },
    shadow: { title: t("home.challenges.shadow.title"), text: t("home.challenges.shadow.text") },
    walk: { title: t("home.challenges.walk.title"), text: t("home.challenges.walk.text") },
    builder: { title: t("home.challenges.builder.title"), text: t("home.challenges.builder.text") },
    no_jump: { title: t("home.challenges.no_jump.title"), text: t("home.challenges.no_jump.text") },
    pilates: { title: t("home.challenges.pilates.title"), text: t("home.challenges.pilates.text") },
  };

  return (
    <main className="space-y-6 bg-gradient-to-b from-slate-50 to-slate-100 px-3 pb-8 pt-3 sm:px-6 lg:pt-6 dark:from-transparent dark:to-transparent">
      {/* Wide screens: the hero on two thirds, the week and the challenge of the day beside it */}
      <div className="space-y-6 xl:grid xl:grid-cols-3 xl:gap-6 xl:space-y-0">
        {/* Hero: dark and gold in both themes (the brand), the mascot, the main action */}
        <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0c0a09] via-[#1c1917] to-[#451a03] p-5 text-white shadow-xl ring-1 ring-amber-400/25 sm:p-7 xl:col-span-2 xl:flex xl:flex-col xl:justify-center rtl:bg-gradient-to-bl">
          <div aria-hidden className="pointer-events-none absolute -end-16 -top-20 h-56 w-56 rounded-full bg-amber-500/30 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-24 -start-10 h-48 w-48 rounded-full bg-orange-600/20 blur-3xl" />
          <div className="relative flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-amber-300">SahaFit</p>
              <h1 className="mt-1 text-2xl font-black leading-tight tracking-tight sm:text-3xl">
                <HomeGreeting />
              </h1>
              <p className="mt-1 text-lg font-bold text-amber-200">{t("home.hero_title")}</p>
            </div>
            <Image
              alt=""
              className="h-24 w-24 flex-none drop-shadow-[0_8px_24px_rgba(245,158,11,0.45)] motion-safe:animate-float sm:h-32 sm:w-32"
              height={128}
              priority
              src="/images/emojis/SahaFitBiceps.png"
              width={128}
            />
          </div>
          {/* Full width under the greeting and the mascot: the presentation for members and coaches is several sentences long */}
          <p className="relative mt-3 max-w-2xl text-sm leading-relaxed text-white/85">
            {t("home.hero_subtitle", {
              brand: <strong className="font-black text-amber-300">SahaFit</strong>,
              members: <strong className="font-bold text-sky-300">{t("home.hero_members")}</strong>,
              coaches: <strong className="font-bold text-emerald-300">{t("home.hero_coaches")}</strong>,
            })}
          </p>
          <div className="relative mt-5 flex flex-wrap gap-2">
            <Link
              className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-5 text-base font-black text-amber-950 !no-underline shadow-lg shadow-amber-500/30 transition active:scale-[0.98] rtl:bg-gradient-to-l"
              href={`/${locale}/seance`}
            >
              <Dumbbell aria-hidden className="h-5 w-5" />
              {t("home.hero_cta")}
            </Link>
            <Link
              className="inline-flex min-h-12 items-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-4 text-sm font-bold text-white !no-underline backdrop-blur transition hover:bg-white/20"
              href={`${hiitVideosHref(locale)}#express`}
            >
              <Zap aria-hidden className="h-4 w-4 text-amber-300" />
              {t("home.hero_quick")}
            </Link>
          </div>
        </section>

        <div className="space-y-6 xl:flex xl:flex-col xl:gap-6 xl:space-y-0">
          <WeekProgressCard />

          {/* Challenge of the day: the same for everybody on a given day */}
          <Link
            className="group relative block overflow-hidden rounded-3xl bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 p-5 text-amber-950 !no-underline shadow-lg shadow-amber-500/20 transition hover:-translate-y-0.5 hover:shadow-xl xl:flex-1 rtl:bg-gradient-to-bl"
            href={challenge.localizedHref}
          >
            <Trophy aria-hidden className="pointer-events-none absolute -bottom-4 -end-3 h-28 w-28 -rotate-12 text-amber-950/15" />
            <div className="relative flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-950/90 px-3 py-1 text-xs font-black uppercase tracking-wide text-amber-300">
                <Target aria-hidden className="h-3.5 w-3.5" />
                {t("home.challenge.label")}
              </span>
              <span className="rounded-full bg-white/40 px-2.5 py-1 text-xs font-bold">{t("home.challenge.minutes", { n: challenge.minutes })}</span>
            </div>
            <h2 className="relative mt-3 text-xl font-black">{challengeText[challenge.key].title}</h2>
            <p className="relative mt-1 max-w-md text-sm font-medium leading-relaxed text-amber-950/85">{challengeText[challenge.key].text}</p>
            <span className="relative mt-3 inline-flex items-center gap-1 text-sm font-black">
              {t("home.challenge.cta")}
              <ChevronRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
            </span>
          </Link>
        </div>
      </div>

      {/* Every service */}
      <section aria-labelledby="home-services-title" className="space-y-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white" id="home-services-title">
            {t("home.services_title")}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">{t("home.services_subtitle")}</p>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5">
          {tiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <li key={tile.key}>
                <Link
                  className={cn(
                    "group relative flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-3xl bg-gradient-to-br p-3 text-white !no-underline shadow-md transition hover:-translate-y-0.5 hover:shadow-xl",
                    tile.gradient,
                  )}
                  href={tile.href}
                >
                  <Image
                    alt=""
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 240px, 280px"
                    src={tilePhoto(tile.key)}
                  />
                  <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/5" />
                  <span className="absolute start-3 top-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur">
                    <Icon aria-hidden className="h-5 w-5" />
                  </span>
                  {tile.isNew && (
                    <span className="absolute end-3 top-3 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase text-amber-950">
                      {t("home.new_badge")}
                    </span>
                  )}
                  <span className="relative text-base font-black leading-tight">{tileText[tile.key].title}</span>
                  <span className="relative mt-1 text-xs leading-snug text-white/85">{tileText[tile.key].text}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Also */}
      <nav aria-labelledby="home-more-title">
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400" id="home-more-title">
          {t("home.more_title")}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {[
            { href: `/${locale}/profile`, icon: User, label: t("home.profile") },
            { href: `/${locale}/statistics`, icon: Activity, label: t("home.services.stats.title") },
            { href: `/${locale}/share`, icon: Share2, label: t("home.share") },
          ].map(({ href, icon: Icon, label }) => (
            <li key={href}>
              <Link
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 !no-underline transition hover:border-amber-400 dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-200"
                href={href}
              >
                <Icon aria-hidden className="h-4 w-4 text-amber-500" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
