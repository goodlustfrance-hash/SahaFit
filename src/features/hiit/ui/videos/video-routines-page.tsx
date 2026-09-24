import { ChevronRight, HeartPulse, Timer } from "lucide-react";
import { getI18n } from "locales/server";

import { routinesByCategory } from "../../model/video-routines";
import { hiitHref } from "../../hiit-paths";
import { RoutineVideoCard } from "./routine-video-card";
import { ActiveVideoProvider } from "./active-video";

import type { VideoRoutineCategory } from "../../model/video-routines";

import { Link } from "@/components/ui/link";

/**
 * "Séances vidéo perte de poids" (/hiit/videos): complete follow-along sessions on YouTube, grouped by kind (HIIT, Tabata,
 * cardio without jumps, indoor walking, full body, express), next to the interval timer of the module.
 */
export async function VideoRoutinesPage({ locale }: { locale: string }) {
  const t = await getI18n();
  const groups = routinesByCategory();

  const categoryText: Record<VideoRoutineCategory, { title: string; hint: string }> = {
    hiit: { title: t("hiit.videos.categories.hiit.title"), hint: t("hiit.videos.categories.hiit.hint") },
    tabata: { title: t("hiit.videos.categories.tabata.title"), hint: t("hiit.videos.categories.tabata.hint") },
    low_impact: { title: t("hiit.videos.categories.low_impact.title"), hint: t("hiit.videos.categories.low_impact.hint") },
    walking: { title: t("hiit.videos.categories.walking.title"), hint: t("hiit.videos.categories.walking.hint") },
    full_body: { title: t("hiit.videos.categories.full_body.title"), hint: t("hiit.videos.categories.full_body.hint") },
    express: { title: t("hiit.videos.categories.express.title"), hint: t("hiit.videos.categories.express.hint") },
  };

  return (
    <div className="space-y-6">
      {/* Same dark amber as the HIIT setup header: white text keeps an AA contrast over the whole gradient */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#78350f] via-[#92400e] to-[#b45309] p-5 text-white shadow-lg rtl:bg-gradient-to-bl sm:p-6">
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{t("hiit.videos.title")}</h1>
        <p className="mt-2 max-w-lg leading-relaxed text-white">{t("hiit.videos.subtitle")}</p>
      </header>

      <nav aria-label={t("hiit.videos.categories_label")}>
        <ul className="flex flex-wrap gap-2">
          {groups.map(([category]) => (
            <li key={category}>
              <a
                className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-700 !no-underline transition-colors hover:border-amber-400 dark:border-slate-600 dark:text-slate-200"
                href={`#${category}`}
              >
                {categoryText[category].title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <p
        className="flex gap-3 rounded-2xl border border-amber-400/60 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100"
        role="note"
      >
        <HeartPulse aria-hidden className="mt-0.5 h-5 w-5 flex-none text-amber-600 dark:text-amber-400" />
        {t("hiit.videos.safety")}
      </p>

      <ActiveVideoProvider>
        {groups.map(([category, routines]) => (
          <section aria-labelledby={`${category}-title`} className="scroll-mt-24 space-y-3" id={category} key={category}>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white" id={`${category}-title`}>
                {categoryText[category].title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">{categoryText[category].hint}</p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {routines.map((routine) => (
                <RoutineVideoCard key={routine.videoId} routine={routine} />
              ))}
            </div>
          </section>
        ))}
      </ActiveVideoProvider>

      <Link
        className="group flex items-center gap-4 rounded-2xl border-2 border-amber-500/60 bg-amber-500/10 p-4 !no-underline transition-colors hover:bg-amber-500/20"
        href={hiitHref(locale)}
      >
        <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-amber-500 text-amber-950">
          <Timer aria-hidden className="h-6 w-6" />
        </span>
        <span className="flex-1">
          <span className="block font-bold text-slate-900 dark:text-white">{t("hiit.videos.timer_title")}</span>
          <span className="block text-sm text-slate-600 dark:text-slate-300">{t("hiit.videos.timer_hint")}</span>
        </span>
        <ChevronRight aria-hidden className="h-5 w-5 flex-none text-amber-600 rtl:rotate-180 dark:text-amber-400" />
      </Link>

      <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t("hiit.videos.source_note")}</p>
    </div>
  );
}
