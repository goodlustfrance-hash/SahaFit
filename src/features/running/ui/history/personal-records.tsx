"use client";

import Link from "next/link";
import { BadgeCheck, Keyboard, Medal, Trophy } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { sectionClass } from "../styles";
import { runDetailHref } from "../running-paths";
import { formatDistance, formatDuration, formatPace } from "../../model/format";

import type { ReactNode } from "react";
import type { PersonalRecords, RecordProvenance } from "../../model/records";

const BEST_EFFORT_KEYS = {
  1000: "best_1000",
  5000: "best_5000",
  10000: "best_10000",
  21097: "best_21097",
  42195: "best_42195",
} as const;

function ProvenanceTag({ provenance }: { provenance: RecordProvenance }) {
  const t = useI18n();
  return provenance === "gps" ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
      <BadgeCheck aria-hidden className="h-3 w-3" />
      {t("running_history.records.gps_verified")}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-800 dark:bg-violet-500/15 dark:text-violet-300">
      <Keyboard aria-hidden className="h-3 w-3" />
      {t("running_history.records.manual")}
    </span>
  );
}

interface RecordRowProps {
  label: string;
  value: string;
  detail: ReactNode;
  runId: string;
  provenance: RecordProvenance;
}

function RecordRow({ label, value, detail, runId, provenance }: RecordRowProps) {
  const locale = useCurrentLocale();
  return (
    <li>
      <Link
        className="flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 !no-underline transition-colors hover:bg-amber-500/10"
        href={runDetailHref(locale, runId)}
      >
        <Medal aria-hidden className="h-5 w-5 flex-none text-amber-500" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-slate-900 dark:text-white">{label}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-2">
            <ProvenanceTag provenance={provenance} />
            <span className="text-xs text-slate-500 dark:text-slate-400">{detail}</span>
          </span>
        </span>
        <span className="flex-none text-lg font-black tabular-nums text-slate-900 dark:text-white" dir="ltr">
          {value}
        </span>
      </Link>
    </li>
  );
}

interface PersonalRecordsCardProps {
  records: PersonalRecords | null;
  loading: boolean;
  /** Short note on which runs were used (e.g. only those whose route is on this device). */
  scopeNote?: string | null;
}

/** Longest run and best efforts; GPS records and manual entries are never mixed. */
export function PersonalRecordsCard({ records, loading, scopeNote }: PersonalRecordsCardProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const empty = !records || (!records.longest && records.bestEfforts.length === 0 && !records.manual.longest);
  const pace = (secPerKm: number) => t("running_history.records.pace", { pace: formatPace(secPerKm) });

  return (
    <section aria-labelledby="run-records-title" className={sectionClass}>
      <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white" id="run-records-title">
        <Trophy aria-hidden className="h-5 w-5 text-amber-500" />
        {t("running_history.records.title")}
      </h2>
      {loading && empty ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("running_history.records.loading")}</p>
      ) : empty ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("running_history.records.none")}</p>
      ) : (
        <ul className="-mx-2 divide-y divide-slate-100 dark:divide-slate-700/60">
          {records?.longest ? (
            <RecordRow
              detail={<span dir="ltr">{formatDuration(records.longest.durationMs)}</span>}
              label={t("running_history.records.longest")}
              provenance={records.longest.provenance}
              runId={records.longest.runId}
              value={formatDistance(records.longest.distanceM, locale)}
            />
          ) : null}
          {records?.bestEfforts.map((effort) => {
            const key = BEST_EFFORT_KEYS[Math.floor(effort.distanceM) as keyof typeof BEST_EFFORT_KEYS];
            return (
              <RecordRow
                detail={<span dir="ltr">{pace(effort.paceSecPerKm)}</span>}
                key={effort.distanceM}
                label={key ? t(`running_history.records.${key}`) : formatDistance(effort.distanceM, locale)}
                provenance={effort.provenance}
                runId={effort.runId}
                value={formatDuration(effort.durationMs)}
              />
            );
          })}
          {records?.manual.longest ? (
            <RecordRow
              detail={<span dir="ltr">{formatDuration(records.manual.longest.durationMs)}</span>}
              label={t("running_history.records.manual_longest")}
              provenance="manual"
              runId={records.manual.longest.runId}
              value={formatDistance(records.manual.longest.distanceM, locale)}
            />
          ) : null}
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t("running_history.records.hint")}</p>
      {scopeNote ? <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{scopeNote}</p> : null}
    </section>
  );
}
