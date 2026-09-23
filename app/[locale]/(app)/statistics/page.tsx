
import { Trophy } from "lucide-react";
import { getI18n } from "locales/server";

import { StatisticsOverview } from "@/features/statistics/components/StatisticsOverview";
import { ExercisesBrowser } from "@/features/statistics/components/ExercisesBrowser";
import { RunningStatsCard } from "@/features/running/ui/cards/running-stats-card";
import { Link } from "@/components/ui/link";

export default async function StatisticsPage() {
  const t = await getI18n();
  return (
    <div className="container mx-auto px-2 sm:px-4 py-8 max-w-7xl">
      <div className="text-center mb-8">
        <h1 className="text-3xl sm:text-5xl font-black mb-3 bg-gradient-to-r from-[#f59e0b] via-[#fcd34d] to-[#fbbf24] bg-clip-text text-transparent">
          {t("statistics.title")}
        </h1>
        <p className="text-base sm:text-xl text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">{t("statistics.page_subtitle")}</p>
      </div>

      <StatisticsOverview />

      <RunningStatsCard />

      <Link className="mb-8 flex items-center justify-center gap-2 rounded-xl border border-amber-500/50 px-4 py-3 font-semibold text-amber-700 !no-underline dark:text-amber-300" href="/leaderboard">
        <Trophy className="h-5 w-5" />
        {t("bottom_navigation.leaderboard")}
      </Link>

      <h2 className="mb-4 text-2xl font-bold text-slate-900 dark:text-white">{t("statistics_overview.by_exercise")}</h2>
      <ExercisesBrowser />
    </div>
  );
}
