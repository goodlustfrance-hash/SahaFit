"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CloudOff, Footprints, LoaderCircle, Plus, RotateCw, TriangleAlert, UserX } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { downloadBlob } from "../summary/run-files";
import { useRunMutations, useRunRecords } from "../../service/run-history-service";
import { useRunList } from "./use-run-list";
import { RunTotals } from "./run-totals";
import { RunRow } from "./run-row";
import { PersonalRecordsCard } from "./personal-records";
import { HistoryFilters } from "./history-filters";
import { filterRuns, matchesType } from "./history-filter";
import { AttachGuestRunsCard, HistoryDataSection } from "./history-data-section";
import { runningHref } from "../running-paths";

import type { ReactNode } from "react";
import type { HistoryPeriod, HistoryType } from "./history-filter";

function Notice({ icon, children, action }: { icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-slate-700 dark:text-slate-200" role="status">
      <span className="mt-0.5 flex-none text-amber-600 dark:text-amber-400">{icon}</span>
      <div className="flex-1">
        <p>{children}</p>
        {action}
      </div>
    </div>
  );
}

/** History of runs: filters, totals and chart, list, personal records, data (export, delete, attach). */
export function RunHistoryScreen() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const list = useRunList();
  const recordsQuery = useRunRecords();
  const mutations = useRunMutations();
  const [period, setPeriod] = useState<HistoryPeriod>("all");
  const [type, setType] = useState<HistoryType>("all");

  const { runs, ownerId } = list;
  // "Now" moves with the data, so the current week and month stay right on a page left open
  const now = useMemo(() => new Date(), [runs]);
  const filtered = useMemo(() => filterRuns(runs, period, type, now), [runs, period, type, now]);
  const chartItems = useMemo(() => runs.filter((run) => matchesType(run.mode, type)).map((run) => run.listItem), [runs, type]);
  const totalsItems = useMemo(() => filtered.map((run) => run.listItem), [filtered]);
  const someOnServerOnly = runs.some((run) => run.origin === "server");

  const exportAll = async () => {
    const result = await mutations.exportAllRuns();
    if (!downloadBlob(result.blob, result.filename)) throw new Error("download");
    return {
      name: result.filename,
      deviceOnly: ownerId !== null && result.account !== "ok",
      accountMismatch: result.account === "account_mismatch",
    };
  };

  const deleteAll = async () => {
    const result = await mutations.deleteAllRuns();
    return { serverFailed: result.server === "failed", accountMismatch: result.server === "account_mismatch", skipped: result.skipped };
  };

  const attachGuestRuns = async () => {
    if (ownerId) await mutations.attachGuestRuns(ownerId);
  };

  let notice: ReactNode = null;
  if (list.server === "offline") notice = <Notice icon={<CloudOff className="h-4 w-4" />}>{t("running_history.history.offline")}</Notice>;
  else if (list.server === "error") notice = <Notice icon={<TriangleAlert className="h-4 w-4" />}>{t("running_history.history.server_error")}</Notice>;
  else if (list.server === "unauthorized") notice = <Notice icon={<TriangleAlert className="h-4 w-4" />}>{t("running_history.history.unauthorized")}</Notice>;
  else if (list.server === "account_mismatch") notice = <Notice icon={<UserX className="h-4 w-4" />}>{t("running_history.history.account_mismatch")}</Notice>;

  return (
    <main className="flex flex-col">
      <header className="relative overflow-hidden bg-gradient-to-br from-[#78350f] via-[#b45309] to-[#d97706] rtl:bg-gradient-to-bl p-6 text-white sm:p-8">
        <Footprints aria-hidden className="absolute -end-4 -top-4 h-32 w-32 rotate-12 text-white/15" />
        <h1 className="relative mb-2 text-2xl font-bold tracking-tight sm:text-3xl">{t("running_history.title")}</h1>
        <p className="relative max-w-lg text-base leading-relaxed text-white">{t("running_history.subtitle")}</p>
        <Link
          className="relative mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-5 font-bold text-amber-800 shadow-lg shadow-amber-900/20 !no-underline transition hover:bg-amber-50"
          href={runningHref(locale)}
        >
          <Plus aria-hidden className="h-5 w-5" />
          {t("running_history.new_run")}
        </Link>
      </header>

      <div className="space-y-6 p-4 sm:p-6">
        {notice}
        {list.server === "pending" && !list.loading ? (
          // The runs of this device are shown; those of the account are still on their way
          <p className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400" role="status">
            <LoaderCircle aria-hidden className="h-4 w-4 flex-none animate-spin text-amber-500" />
            {t("running_history.history.server_loading")}
          </p>
        ) : null}
        {list.localError ? <Notice icon={<TriangleAlert className="h-4 w-4" />}>{t("running_history.history.local_error")}</Notice> : null}
        {ownerId && !list.loading ? <AttachGuestRunsCard count={list.guestRunCount} onAttach={attachGuestRuns} /> : null}

        {list.loading ? (
          <div aria-busy className="space-y-3" role="status">
            <span className="sr-only">{t("running_history.history.loading")}</span>
            <div className="h-24 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-56 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
          </div>
        ) : list.failed ? (
          <Notice
            action={
              <button
                className="mt-2 inline-flex min-h-12 items-center gap-2 rounded-full border border-amber-500 px-4 font-semibold text-amber-800 dark:text-amber-300"
                onClick={list.refetch}
                type="button"
              >
                <RotateCw aria-hidden className="h-4 w-4" />
                {t("running_history.history.retry")}
              </button>
            }
            icon={<TriangleAlert className="h-4 w-4" />}
          >
            {t("running_history.history.load_error")}
          </Notice>
        ) : runs.length === 0 ? (
          <section className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6 text-center">
            <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-amber-500 text-amber-950">
              <Footprints aria-hidden className="h-7 w-7" />
            </span>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t("running_history.history.empty_title")}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-300">{t("running_history.history.empty_text")}</p>
            <Link
              className="mt-4 inline-flex min-h-12 items-center justify-center rounded-full bg-amber-500 px-5 font-semibold text-amber-950 !no-underline hover:bg-amber-400"
              href={runningHref(locale)}
            >
              {t("running_history.history.start")}
            </Link>
          </section>
        ) : (
          <>
            <HistoryFilters onPeriodChange={setPeriod} onTypeChange={setType} period={period} type={type} />
            <RunTotals chartItems={chartItems} items={totalsItems} now={now} />

            <section aria-labelledby="run-list-title">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white" id="run-list-title">
                  {t("running_history.history.list_title")}
                </h2>
                <span className="text-sm text-slate-500 dark:text-slate-400">{t("running_history.history.runs_count", { count: filtered.length })}</span>
              </div>
              {filtered.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500 dark:border-slate-600 dark:text-slate-400">
                  {t("running_history.history.empty_filtered")}
                </p>
              ) : (
                <ul className="space-y-2">
                  {filtered.map((run) => (
                    <li key={run.id}>
                      <RunRow run={run} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <PersonalRecordsCard
              loading={recordsQuery.isPending}
              records={recordsQuery.data?.records ?? null}
              scopeNote={someOnServerOnly ? t("running_history.records.scope_local") : null}
            />
          </>
        )}

        {!list.loading ? (
          <HistoryDataSection
            hasRuns={runs.length > 0}
            localOnly={ownerId === null}
            onDeleteAll={deleteAll}
            onExportAll={exportAll}
          />
        ) : null}
      </div>
    </main>
  );
}
