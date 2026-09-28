"use client";

import { useEffect, useMemo, useState } from "react";
import { EyeOff, FileDown, FileSpreadsheet, LoaderCircle, Map as MapIcon, Share2, ShieldCheck, Trash2 } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { formatDistance, formatDuration, formatPace, NO_VALUE } from "../../model/format";
import { CSV_LAP_COLUMNS, CSV_SUMMARY_FIELDS, toCsv, toGpx } from "../../model/export";
import { shareableTrace } from "./share-trace";
import { renderShareImage } from "./share-image";
import { downloadBlob, MIME } from "./run-files";
import { fileTimestamp, formatLongDate } from "./run-dates";
import { summaryProvenance } from "./metric-provenance";
import { ConfirmDialog } from "./confirm-dialog";
import { secondaryButtonClass, sectionClass } from "../styles";

import type { RunMode, RunSummary, TrackPoint } from "../../model/types";
import type { CsvLabels, GpxRun } from "../../model/export";

import { cn } from "@/shared/lib/utils";

interface RunActionsProps {
  /** Title typed by the runner (null when none): exported as is, never replaced by a generated one. */
  title: string | null;
  /** Title shown and shared (the runner's, or "Run of {date}"). */
  displayTitle: string;
  mode: RunMode;
  summary: RunSummary;
  track: readonly TrackPoint[];
  /** Raw fixes with their final status and segment; null when the log is not available. */
  gpx: GpxRun | null;
  /** The run exists only on this device (guest run): changes the delete warning. */
  localOnly: boolean;
  /** An unfinished run cannot be deleted from here (the run screen offers it). */
  canDelete: boolean;
  onDelete(): Promise<void>;
}

type Feedback = { tone: "ok" | "error"; text: string } | null;

const isAbort = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

/**
 * GPX and CSV files, share (numbers only unless the route map is explicitly added, its start and finish hidden unless
 * the runner shows them too, e.g. for a coach), delete.
 */
export function RunActions({ title, displayTitle, mode, summary, track, gpx, localOnly, canDelete, onDelete }: RunActionsProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [includeTrace, setIncludeTrace] = useState(false);
  const [hideEnds, setHideEnds] = useState(true);
  // The image is prepared as soon as it is requested: sharing must happen right in the tap (user activation)
  const [image, setImage] = useState<{ state: "idle" | "preparing" | "failed" } | { state: "ready"; file: File; url: string | null }>({
    state: "idle",
  });
  const [sharing, setSharing] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const baseName = `sahafit-run-${fileTimestamp(summary.startedAt)}`;
  const trimmedTrace = useMemo(() => shareableTrace(track), [track]);
  const fullTrace = useMemo(() => shareableTrace(track, 0), [track]);
  const trace = hideEnds ? trimmedTrace : fullTrace;
  const traceAvailable = fullTrace.length > 0;
  const gpxAvailable = gpx !== null && track.length > 0;

  const csvLabels = (): CsvLabels => ({
    field: t("running_history.csv.field"),
    value: t("running_history.csv.value"),
    summary: Object.fromEntries(CSV_SUMMARY_FIELDS.map((field) => [field, t(`running_history.csv.summary.${field}`)])) as CsvLabels["summary"],
    laps: Object.fromEntries(CSV_LAP_COLUMNS.map((column) => [column, t(`running_history.csv.laps.${column}`)])) as CsvLabels["laps"],
  });

  const saveFile = (content: string, extension: "gpx" | "csv") => {
    const name = `${baseName}.${extension}`;
    try {
      const ok = downloadBlob(new Blob([content], { type: MIME[extension] }), name);
      setFeedback(ok ? { tone: "ok", text: t("running_history.export.done", { name }) } : { tone: "error", text: t("running_history.export.error") });
    } catch {
      setFeedback({ tone: "error", text: t("running_history.export.error") });
    }
  };

  const exportGpx = () => {
    if (!gpx) return;
    try {
      saveFile(toGpx(gpx), "gpx");
    } catch {
      setFeedback({ tone: "error", text: t("running_history.export.error") });
    }
  };

  const exportCsv = () => {
    try {
      saveFile(toCsv(summary, summary.laps, { title, mode, labels: csvLabels() }), "csv");
    } catch {
      setFeedback({ tone: "error", text: t("running_history.export.error") });
    }
  };

  const provenance = summaryProvenance(summary, mode);
  const distanceText = provenance.distance.kind === "unavailable" ? NO_VALUE : formatDistance(summary.distanceM, locale);
  const paceText = provenance.pace.kind === "unavailable" ? NO_VALUE : formatPace(summary.avgPaceSecPerKm);
  const durationText = formatDuration(summary.activeMs);
  const dateText = formatLongDate(summary.startedAt, locale);

  // Numbers only: no place, no route, no weight
  const shareText = () => {
    const lines = [
      displayTitle,
      dateText,
      distanceText === NO_VALUE ? durationText : t("running_history.share.text_distance_time", { distance: distanceText, duration: durationText }),
    ];
    if (paceText !== NO_VALUE) lines.push(t("running_history.share.text_pace", { pace: paceText }));
    lines.push(t("running_history.share.text_footer"));
    return lines.join("\n");
  };

  const wantsImage = includeTrace && traceAvailable;
  // Hiding the ends of a short route can leave nothing to draw: the image waits for the runner to show them
  const imagePossible = trace.length > 0;
  useEffect(() => {
    if (!wantsImage || !imagePossible) {
      setImage({ state: "idle" });
      return;
    }
    let cancelled = false;
    let url: string | null = null;
    setImage({ state: "preparing" });
    renderShareImage(trace, {
      title: displayTitle,
      subtitle: dateText,
      figures: [
        { value: distanceText, label: t("running_history.metrics.distance") },
        { value: durationText, label: t("running_history.metrics.active_time") },
        { value: paceText === NO_VALUE ? NO_VALUE : `${paceText} ${t("running_history.per_km")}`, label: t("running_history.metrics.avg_pace") },
      ],
      footer: t("running_history.share.image_footer"),
      rtl: typeof document !== "undefined" && document.documentElement.dir === "rtl",
    }, { map: true, ends: !hideEnds })
      .then((blob) => {
        if (cancelled) return;
        if (!blob) {
          setImage({ state: "failed" });
          return;
        }
        // Preview of exactly what will be shared
        url = typeof URL.createObjectURL === "function" ? URL.createObjectURL(blob) : null;
        setImage({ state: "ready", file: new File([blob], `${baseName}.png`, { type: MIME.png }), url });
      })
      .catch(() => {
        if (!cancelled) setImage({ state: "failed" });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [wantsImage, imagePossible, trace, hideEnds, displayTitle, dateText, distanceText, durationText, paceText, baseName]);

  const share = async () => {
    setSharing(true);
    setFeedback(null);
    const text = shareText();
    try {
      const nav = typeof navigator !== "undefined" ? navigator : null;
      if (wantsImage) {
        if (image.state !== "ready") {
          setFeedback({ tone: "error", text: t("running_history.share.error") });
          return;
        }
        const data: ShareData = { files: [image.file], text, title: displayTitle };
        if (nav?.share && nav.canShare?.(data)) {
          await nav.share(data);
          return;
        }
        // No file sharing here: the image is downloaded, the text is copied when possible
        const downloaded = downloadBlob(image.file, image.file.name);
        await nav?.clipboard?.writeText(text).catch(() => undefined);
        setFeedback(downloaded ? { tone: "ok", text: t("running_history.share.downloaded") } : { tone: "error", text: t("running_history.share.error") });
        return;
      }
      if (nav?.share) {
        await nav.share({ text, title: displayTitle });
        return;
      }
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(text);
        setFeedback({ tone: "ok", text: t("running_history.share.copied") });
        return;
      }
      setFeedback({ tone: "error", text: t("running_history.share.unavailable") });
    } catch (error) {
      if (!isAbort(error)) setFeedback({ tone: "error", text: t("running_history.share.error") });
    } finally {
      setSharing(false);
    }
  };

  return (
    <section aria-labelledby="run-actions-title" className={sectionClass}>
      <h2 className="mb-3 text-lg font-bold text-slate-900 dark:text-white" id="run-actions-title">
        {t("running_history.export.title")}
      </h2>

      <div className="grid gap-2 sm:grid-cols-2">
        <button className={cn(secondaryButtonClass, "justify-start text-start")} disabled={!gpxAvailable} onClick={exportGpx} type="button">
          <FileDown aria-hidden className="h-5 w-5 flex-none text-amber-500" />
          <span className="flex flex-col">
            <span>{t("running_history.export.gpx")}</span>
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              {gpxAvailable ? t("running_history.export.gpx_hint") : t("running_history.export.gpx_unavailable")}
            </span>
          </span>
        </button>
        <button className={cn(secondaryButtonClass, "justify-start text-start")} onClick={exportCsv} type="button">
          <FileSpreadsheet aria-hidden className="h-5 w-5 flex-none text-amber-500" />
          <span className="flex flex-col">
            <span>{t("running_history.export.csv")}</span>
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{t("running_history.export.csv_hint")}</span>
          </span>
        </button>
      </div>

      <div className="mt-4 rounded-2xl bg-slate-50 p-3 dark:bg-slate-900/50">
        <p className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
          <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 flex-none text-emerald-500" />
          {t("running_history.share.privacy")}
        </p>
        <label
          className={cn(
            "mt-3 flex min-h-12 items-start gap-3 rounded-xl px-1 py-2",
            traceAvailable ? "cursor-pointer" : "cursor-not-allowed opacity-60",
          )}
        >
          <input
            checked={includeTrace && traceAvailable}
            className="toggle toggle-warning mt-0.5 flex-none"
            disabled={!traceAvailable}
            onChange={(event) => setIncludeTrace(event.target.checked)}
            type="checkbox"
          />
          <span className="flex flex-col">
            <span className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
              <MapIcon aria-hidden className="h-4 w-4 text-amber-500" />
              {t("running_history.share.include_trace")}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {traceAvailable ? t("running_history.share.include_trace_hint") : t("running_history.share.no_route")}
            </span>
          </span>
        </label>
        {wantsImage ? (
          <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl px-1 py-2">
            <input
              checked={hideEnds}
              className="toggle toggle-warning mt-0.5 flex-none"
              onChange={(event) => setHideEnds(event.target.checked)}
              type="checkbox"
            />
            <span className="flex flex-col">
              <span className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                <EyeOff aria-hidden className="h-4 w-4 text-amber-500" />
                {t("running_history.share.hide_ends")}
              </span>
              <span className={cn("text-xs", hideEnds ? "text-slate-500 dark:text-slate-400" : "text-amber-700 dark:text-amber-300")}>
                {hideEnds ? t("running_history.share.hide_ends_hint") : t("running_history.share.full_route_hint")}
              </span>
            </span>
          </label>
        ) : null}
        {wantsImage && !imagePossible ? (
          <p className="my-2 text-xs text-red-600 dark:text-red-400">{t("running_history.share.trace_unavailable")}</p>
        ) : null}
        {wantsImage && image.state === "ready" && image.url ? (
          <img alt={t("running_history.share.preview_alt")} className="mx-auto my-2 max-h-72 rounded-xl border border-slate-200 dark:border-slate-700" src={image.url} />
        ) : null}
        {wantsImage && image.state === "preparing" ? (
          <p className="my-2 text-xs text-slate-500 dark:text-slate-400">{t("running_history.share.preparing")}</p>
        ) : null}
        {wantsImage && image.state === "failed" ? (
          <p className="my-2 text-xs text-red-600 dark:text-red-400">{t("running_history.share.image_failed")}</p>
        ) : null}
        <button
          className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-5 font-bold text-amber-950 shadow-md shadow-amber-500/20 transition active:scale-[0.99] disabled:opacity-60"
          disabled={sharing || (wantsImage && image.state !== "ready")}
          onClick={share}
          type="button"
        >
          {sharing || (wantsImage && image.state === "preparing") ? (
            <LoaderCircle aria-hidden className="h-5 w-5 animate-spin" />
          ) : (
            <Share2 aria-hidden className="h-5 w-5" />
          )}
          {t("running_history.share.button")}
        </button>
      </div>

      <p aria-live="polite" className="mt-3 min-h-5 text-sm">
        {feedback ? (
          <span className={feedback.tone === "ok" ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>{feedback.text}</span>
        ) : null}
      </p>

      {canDelete ? (
        <button
          className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-red-300 px-4 font-semibold text-red-600 transition hover:bg-red-50 dark:border-red-500/40 dark:text-red-400 dark:hover:bg-red-500/10"
          onClick={() => setConfirmDelete(true)}
          type="button"
        >
          <Trash2 aria-hidden className="h-4 w-4" />
          {t("running_history.delete.button")}
        </button>
      ) : null}

      <ConfirmDialog
        cancelLabel={t("running_history.delete.cancel")}
        confirmLabel={t("running_history.delete.confirm")}
        description={localOnly ? t("running_history.delete.confirm_text_local") : t("running_history.delete.confirm_text")}
        errorText={t("running_history.delete.error")}
        onConfirm={onDelete}
        onOpenChange={setConfirmDelete}
        open={confirmDelete}
        title={t("running_history.delete.confirm_title")}
      />
    </section>
  );
}
