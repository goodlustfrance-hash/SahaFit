"use client";

import Link from "next/link";
import { ChevronRight, Footprints } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { runningHistoryHref, runningHref } from "../running-paths";
import { useRunList } from "../history/use-run-list";
import { RunRow } from "../history/run-row";

const LATEST_COUNT = 3;

/** "Mes courses" on the profile page: the 3 latest runs and a link to the history. */
export function ProfileRunsSection() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const { runs, loading } = useRunList();
  const latest = runs.slice(0, LATEST_COUNT);

  return (
    <section aria-labelledby="profile-runs-title" className="mt-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white" id="profile-runs-title">
          <Footprints aria-hidden className="h-5 w-5 text-amber-500" />
          {t("running_history.profile.title")}
        </h2>
        {runs.length > 0 ? (
          <Link
            className="inline-flex min-h-12 items-center gap-1 rounded-full px-3 text-sm font-semibold text-amber-700 !no-underline hover:bg-amber-500/10 dark:text-amber-300"
            href={runningHistoryHref(locale)}
          >
            {t("running_history.profile.see_all")}
            <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
          </Link>
        ) : null}
      </div>
      {loading && runs.length === 0 ? (
        <div className="space-y-2">
          {Array.from({ length: LATEST_COUNT }, (_, index) => (
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" key={index} />
          ))}
        </div>
      ) : runs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-5 text-center dark:border-slate-600">
          <p className="text-sm text-slate-600 dark:text-slate-300">{t("running_history.profile.empty")}</p>
          <Link
            className="mt-3 inline-flex min-h-12 items-center justify-center rounded-full bg-amber-500 px-5 font-semibold text-amber-950 !no-underline hover:bg-amber-400"
            href={runningHref(locale)}
          >
            {t("running_history.profile.start")}
          </Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {latest.map((run) => (
            <li key={run.id}>
              <RunRow run={run} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
