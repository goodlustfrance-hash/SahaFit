"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CircleCheck, CloudOff, CloudUpload, LoaderCircle, Map as MapIcon, RotateCw, SearchX, TriangleAlert } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { detailSyncHint } from "./sync-hint";
import { SyncBadge } from "./sync-badge";
import { RunQuality } from "./run-quality";
import { RunMetrics } from "./run-metrics";
import { RunMetaForm } from "./run-meta-form";
import { RunManualDistance } from "./run-manual-distance";
import { RunLaps } from "./run-laps";
import { RunInterruptions } from "./run-interruptions";
import { formatLongDate, formatTimeOfDay } from "./run-dates";
import { RunActions } from "./run-actions";
import { lapMarkerPositions } from "./lap-markers";
import { sectionClass } from "../styles";
import { runningHistoryHref, runningHref } from "../running-paths";
import { RunMap } from "../run-map";
import { RunHistoryError, useRunDetail, useRunMutations, useRunOwner } from "../../service/run-history-service";

import type { ReactNode } from "react";
import type { RunDetail } from "../../service/run-history-service";
import type { RunMetaValues } from "./run-meta-form";

function BackLink() {
  const t = useI18n();
  const locale = useCurrentLocale();
  return (
    <Link
      className="inline-flex min-h-12 items-center gap-2 rounded-full px-2 text-sm font-semibold text-slate-600 !no-underline hover:text-amber-600 dark:text-slate-300 dark:hover:text-amber-400"
      href={runningHistoryHref(locale)}
    >
      <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
      {t("running_history.detail.back")}
    </Link>
  );
}

function StateCard({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-800/60">
      <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">{icon}</span>
      <h1 className="text-xl font-bold text-slate-900 dark:text-white">{title}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-300">{text}</p>
      {action}
    </section>
  );
}

/** A guest run seen while signed in: it can be saved in the account (signing in again would do nothing). */
function AttachToAccount({ onAttach }: { onAttach(): Promise<number> }) {
  const t = useI18n();
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const attach = async () => {
    setState("busy");
    try {
      await onAttach();
      setState("idle");
    } catch {
      setState("error");
    }
  };
  return (
    <div className="mt-2">
      <p className="text-xs text-white">{t("running_history.sync.attach_hint")}</p>
      <button
        className="mt-2 inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-5 font-bold text-amber-800 shadow-md shadow-amber-900/20 transition hover:bg-amber-50 disabled:opacity-60"
        disabled={state === "busy"}
        onClick={attach}
        type="button"
      >
        {state === "busy" ? <LoaderCircle aria-hidden className="h-5 w-5 animate-spin" /> : <CloudUpload aria-hidden className="h-5 w-5" />}
        {t("running_history.sync.attach_button")}
      </button>
      {state === "error" ? (
        <p className="mt-2 text-xs font-semibold text-white" role="alert">
          {t("running_history.sync.attach_error")}
        </p>
      ) : null}
    </div>
  );
}

function DetailContent({ detail, isNew }: { detail: RunDetail; isNew: boolean }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const router = useRouter();
  const mutations = useRunMutations();
  // Who looks at the run: a guest run seen while signed in can be saved in the account
  const { ownerId: viewerId } = useRunOwner();
  const { summary, track } = detail;
  const syncHint = detailSyncHint(detail, viewerId);

  const displayTitle = detail.title ?? t("running_history.default_title", { date: formatLongDate(summary.startedAt ?? detail.startedAt, locale) });
  const finished = detail.status === "finished" && summary.status === "finished";
  const points = useMemo(() => track.map((p) => ({ lat: p.sLat, lon: p.sLon, segment: p.segment })), [track]);
  const lapMarkers = useMemo(
    () => lapMarkerPositions(track, summary.laps).map((marker) => ({ lat: marker.lat, lon: marker.lon, label: String(marker.number) })),
    [track, summary.laps],
  );
  const gpx = useMemo(
    () => ({
      title: detail.title,
      startedAt: summary.startedAt,
      fixes: detail.fixes,
      statuses: detail.statuses,
      segments: detail.segments,
      // Engine times (device clock offset and clock set-backs corrected), never the raw device timestamps
      times: track.map((point) => [point.seq, point.t] as const),
    }),
    [detail, summary.startedAt, track],
  );
  const recovered = summary.quality.flags.includes("recovered");

  const saveMeta = (values: RunMetaValues) => mutations.updateRunMeta(detail.id, values);
  const saveDistance = (meters: number) => mutations.setManualDistance(detail.id, meters);
  const remove = async () => {
    await mutations.deleteRun(detail.id, detail.revision);
    router.replace(runningHistoryHref(locale));
  };

  const metaForm = detail.editable ? (
    <RunMetaForm
      autoFocusTitle={isNew}
      initial={{ title: detail.title, note: detail.note, feeling: detail.feeling }}
      key={detail.id}
      onSave={saveMeta}
    />
  ) : null;

  return (
    <div className="space-y-5">
      {isNew ? (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/50 bg-emerald-50 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10" role="status">
          <CircleCheck aria-hidden className="h-7 w-7 flex-none text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="font-bold text-emerald-900 dark:text-emerald-200">{t("running_history.detail.new_title")}</p>
            <p className="text-sm text-emerald-800/80 dark:text-emerald-200/80">{t("running_history.detail.new_text")}</p>
          </div>
        </div>
      ) : null}

      <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#78350f] via-[#b45309] to-[#d97706] rtl:bg-gradient-to-bl p-5 text-white shadow-lg shadow-amber-900/20">
        <p className="text-xs font-bold uppercase tracking-wider text-amber-100">{t(`running_history.modes.${detail.mode}`)}</p>
        <h1 className="mt-1 break-words text-2xl font-black tracking-tight sm:text-3xl">{displayTitle}</h1>
        <p className="mt-1 text-sm text-white">
          {/* The date is already in the default title */}
          {detail.title ? `${formatLongDate(summary.startedAt, locale)} · ` : null}
          {summary.startedAt !== null ? t("running_history.detail.started_at", { time: formatTimeOfDay(summary.startedAt, locale) }) : null}
          {summary.endedAt !== null ? (
            <>
              {", "}
              {t("running_history.detail.ended_at", { time: formatTimeOfDay(summary.endedAt, locale) })}
            </>
          ) : null}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <SyncBadge className="border-white/60 bg-white text-slate-900 dark:border-white/60 dark:bg-white dark:text-slate-900" state={detail.syncState} />
        </div>
        {syncHint === "attach" ? <AttachToAccount onAttach={() => mutations.attachGuestRun(detail.id)} /> : null}
        {syncHint === "sign_in" ? <p className="mt-2 text-xs text-white">{t("running_history.sync.local_hint")}</p> : null}
        {syncHint === "pending" ? <p className="mt-2 text-xs text-white">{t("running_history.sync.pending_hint")}</p> : null}
        {syncHint === "error" ? <p className="mt-2 text-xs text-white">{t("running_history.sync.error_hint")}</p> : null}
      </header>

      {!finished ? (
        <div className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-4">
          <p className="font-bold text-slate-900 dark:text-white">{t("running_history.detail.unfinished_title")}</p>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{t("running_history.detail.unfinished_text")}</p>
          <Link
            className="mt-3 inline-flex min-h-12 items-center rounded-full bg-amber-500 px-5 font-semibold text-amber-950 !no-underline hover:bg-amber-400"
            href={runningHref(locale)}
          >
            {t("running_history.detail.open_run")}
          </Link>
        </div>
      ) : null}

      {recovered ? <p className="text-sm text-slate-600 dark:text-slate-300">{t("running_history.detail.recovered")}</p> : null}

      {isNew ? metaForm : null}

      <RunMetrics mode={detail.mode} summary={summary} />

      {detail.mode === "treadmill" && detail.editable ? (
        <RunManualDistance activeMs={summary.activeMs} currentM={detail.manualDistanceM} onSave={saveDistance} />
      ) : null}

      {detail.mode !== "treadmill" ? (
        <section aria-labelledby="run-map-title" className={sectionClass}>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white" id="run-map-title">
            <MapIcon aria-hidden className="h-5 w-5 text-amber-500" />
            {t("running_history.detail.map_title")}
          </h2>
          {points.length > 0 ? (
            <>
              <RunMap className="h-72 sm:h-80" interactive lapMarkers={lapMarkers} points={points} />
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t("running_history.detail.map_hint")}</p>
            </>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t("running_history.detail.map_none")}</p>
          )}
        </section>
      ) : null}

      <RunLaps distanceSource={summary.distanceSource} laps={summary.laps} mode={detail.mode} />
      {detail.mode !== "treadmill" || summary.gaps.length > 0 ? <RunInterruptions gaps={summary.gaps} unobservedMs={summary.unobservedMs} /> : null}
      <RunQuality algorithmVersion={summary.algorithmVersion} quality={summary.quality} />

      {!isNew ? metaForm : null}

      <RunActions
        canDelete={finished}
        displayTitle={displayTitle}
        gpx={detail.fixes.length > 0 ? gpx : null}
        localOnly={detail.ownerId === null}
        mode={detail.mode}
        onDelete={remove}
        summary={summary}
        title={detail.title}
        track={track}
      />
    </div>
  );
}

/** Summary of one run: numbers with their provenance, map, laps, interruptions, data quality, notes, files, share. */
export function RunDetailScreen({ id, isNew }: { id: string; isNew: boolean }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const query = useRunDetail(id);

  let body: ReactNode;
  if (query.isPending) {
    body = (
      <div aria-busy className="space-y-3" role="status">
        <span className="sr-only">{t("running_history.detail.loading")}</span>
        <div className="h-36 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((index) => (
            <div className="h-28 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" key={index} />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  } else if (query.isError) {
    const code = query.error instanceof RunHistoryError ? query.error.code : null;
    const text =
      code === "offline"
        ? t("running_history.detail.offline_text")
        : code === "unauthorized"
          ? t("running_history.detail.unauthorized_text")
          : code === "account_mismatch"
            ? t("running_history.detail.account_mismatch_text")
            : t("running_history.detail.error_text");
    body = (
      <StateCard
        action={
          <button
            className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-full border border-amber-500 px-5 font-semibold text-amber-700 dark:text-amber-300"
            onClick={() => void query.refetch()}
            type="button"
          >
            <RotateCw aria-hidden className="h-4 w-4" />
            {t("running_history.detail.retry")}
          </button>
        }
        icon={code === "offline" ? <CloudOff className="h-6 w-6" /> : <TriangleAlert className="h-6 w-6" />}
        text={text}
        title={t("running_history.detail.error_title")}
      />
    );
  } else if (!query.data) {
    body = (
      <StateCard
        action={
          <Link
            className="mt-4 inline-flex min-h-12 items-center rounded-full bg-amber-500 px-5 font-semibold text-amber-950 !no-underline hover:bg-amber-400"
            href={runningHistoryHref(locale)}
          >
            {t("running_history.detail.back")}
          </Link>
        }
        icon={<SearchX className="h-6 w-6" />}
        text={t("running_history.detail.not_found_text")}
        title={t("running_history.detail.not_found_title")}
      />
    );
  } else {
    body = <DetailContent detail={query.data} isNew={isNew} />;
  }

  return (
    <div className="space-y-3">
      <BackLink />
      {body}
    </div>
  );
}
