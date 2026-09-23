import { createWallClock } from "./engine/wall-clock";
import { createClockOffsetEstimator, isValidFix } from "./engine/fix-input";
import { DEFAULT_ENGINE_CONFIG } from "./config";

import type { FixStatus, Lap, RawFix, RunMode, RunSummary } from "./types";

/**
 * Export of a run to files the runner keeps or imports elsewhere.
 *
 * GPX: the accepted fixes only, with their raw coordinates, one <trkseg> per engine segment. Segments are never
 * joined: what happened between them (pause, signal lost, relocation) was not observed and must not become a
 * straight line in another application. Statuses, segments and times come in as plain data (from the engine track,
 * or from the stored fixes), so this file does not depend on the engine implementation. The <time> of a point is
 * its engine time (TrackPoint.t: device clock offset and clock set-backs corrected), never earlier than the previous
 * point.
 *
 * CSV: a summary section (label, value) then a laps table, RFC 4180 (comma, CRLF, double quotes), dot decimal,
 * UTF-8 BOM so that spreadsheets detect the encoding. Labels are localized by the caller, values stay machine
 * readable (ISO dates, SI units, codes). A value nobody measured is an empty cell, never 0: the moving time of a run
 * without any usable GPS position, the distance and pace of treadmill laps (only the whole run has a distance) and of
 * the laps of a run without distance. The body weight is deliberately not exported.
 */

// ---------------------------------------------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------------------------------------------

/** Characters that XML 1.0 does not allow at all (control characters, lone surrogates, U+FFFE/U+FFFF). */
const XML_INVALID = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

export function escapeXml(text: string): string {
  return text
    .replace(XML_INVALID, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Plain decimal notation of a number, without exponent (XML Schema decimal): the shortest representation that
 * reads back to the same value when there is one, else fixed notation with trailing zeros removed.
 */
function decimal(value: number, maxFractionDigits = 12): string {
  if (Object.is(value, -0)) return "0";
  const shortest = String(value);
  if (!/e/i.test(shortest)) return shortest;
  return value.toFixed(maxFractionDigits).replace(/\.?0+$/, "");
}

const isoTime = (ms: number | null | undefined) => {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return null;
  const date = new Date(ms);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

// ---------------------------------------------------------------------------------------------------------------
// GPX 1.1
// ---------------------------------------------------------------------------------------------------------------

export interface GpxRun {
  title: string | null;
  startedAt: number | null;
  /** Every fix of the run (any status); only the accepted ones are written. */
  fixes: ReadonlyArray<RawFix & { seq: number }>;
  /** Final status per fix seq, e.g. `engine.fixStatuses()` or `[seq, status]` pairs from the stored fixes. */
  statuses: Iterable<readonly [number, FixStatus]>;
  /** Segment per accepted fix seq, e.g. `track.map((p) => [p.seq, p.segment])`. */
  segments: Iterable<readonly [number, number]>;
  /**
   * Engine time per accepted fix seq, e.g. `track.map((p) => [p.seq, p.t])`: the device timestamp corrected for the
   * device clock offset and for a set-back of the system clock during the run. Without it, the times are computed
   * from the fixes with the same corrections as the engine (engineFixTimes), which only misses a set-back first
   * revealed by an event (by at most one GPS interval).
   */
  times?: Iterable<readonly [number, number]>;
}

export interface GpxOptions {
  /** Same normalization as the engine: a device time too far in the future is replaced by the reception time. */
  futureToleranceMs?: number;
}

/**
 * Engine time of every valid fix, recomputed from the fixes alone in seq order: device clock offset (robust estimator
 * over the valid fixes) and set-backs of the system clock seen on the reception times (engine/wall-clock.ts), like the
 * engine does (track-engine rules 2 and 3).
 */
export function engineFixTimes(fixes: ReadonlyArray<RawFix & { seq: number }>, futureToleranceMs: number): Map<number, number> {
  const clock = createWallClock();
  const device = createClockOffsetEstimator();
  const times = new Map<number, number>();
  for (const fix of [...fixes].sort((a, b) => a.seq - b.seq)) {
    const stamp = Number.isFinite(fix.receivedAt) ? clock.stamp(fix.receivedAt, "fix") : null;
    if (stamp?.setBack) device.reset();
    if (!stamp || !isValidFix({ kind: "fix", ...fix })) continue;
    const shifted = fix.timestamp + device.observe(fix.timestamp, fix.receivedAt);
    const t = shifted > fix.receivedAt + futureToleranceMs ? fix.receivedAt : shifted;
    times.set(fix.seq, t + clock.offset());
  }
  return times;
}

const validCoordinate = (fix: RawFix) =>
  Number.isFinite(fix.lat) && Number.isFinite(fix.lon) && Math.abs(fix.lat) <= 90 && Math.abs(fix.lon) <= 180;

export function toGpx(run: GpxRun, options: GpxOptions = {}): string {
  const futureToleranceMs = options.futureToleranceMs ?? DEFAULT_ENGINE_CONFIG.futureToleranceMs;
  const statuses = new Map(run.statuses);
  const segmentOf = new Map(run.segments);
  const timeOf = run.times ? new Map(run.times) : engineFixTimes(run.fixes, futureToleranceMs);

  // Accepted fixes with a known segment, grouped by segment. A fix without a segment cannot be placed without
  // guessing, so it is left out rather than attached to a neighbour.
  const bySegment = new Map<number, Array<RawFix & { seq: number }>>();
  for (const fix of run.fixes) {
    if (statuses.get(fix.seq) !== "accepted" || !validCoordinate(fix)) continue;
    const segment = segmentOf.get(fix.seq);
    if (segment === undefined || !Number.isFinite(segment)) continue;
    const list = bySegment.get(segment) ?? [];
    list.push(fix);
    bySegment.set(segment, list);
  }

  const name = run.title?.trim() ? escapeXml(run.title.trim()) : null;
  const lines: string[] = [
    "<?xml version=\"1.0\" encoding=\"UTF-8\"?>",
    "<gpx version=\"1.1\" creator=\"SahaFit\" xmlns=\"http://www.topografix.com/GPX/1/1\" " +
      "xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\" " +
      "xsi:schemaLocation=\"http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd\">",
  ];
  const startTime = isoTime(run.startedAt);
  if (name || startTime) {
    lines.push("  <metadata>");
    if (name) lines.push(`    <name>${name}</name>`);
    if (startTime) lines.push(`    <time>${startTime}</time>`);
    lines.push("  </metadata>");
  }
  lines.push("  <trk>");
  if (name) lines.push(`    <name>${name}</name>`);
  lines.push("    <type>running</type>");

  // Times never go backwards in the file (importers reject it): a time earlier than the previous one is raised to it
  let previousTime = Number.NEGATIVE_INFINITY;
  for (const segment of [...bySegment.keys()].sort((a, b) => a - b)) {
    const fixes = (bySegment.get(segment) ?? []).slice().sort((a, b) => a.seq - b.seq);
    lines.push("    <trkseg>");
    for (const fix of fixes) {
      lines.push(`      <trkpt lat="${decimal(fix.lat)}" lon="${decimal(fix.lon)}">`);
      // Altitude as reported by the device (the Geolocation API defines it above the WGS84 ellipsoid)
      if (typeof fix.altitude === "number" && Number.isFinite(fix.altitude)) lines.push(`        <ele>${decimal(fix.altitude, 3)}</ele>`);
      const t = timeOf.get(fix.seq);
      const time = typeof t === "number" && Number.isFinite(t) ? isoTime(Math.max(t, previousTime)) : null;
      if (time && typeof t === "number") {
        previousTime = Math.max(t, previousTime);
        lines.push(`        <time>${time}</time>`);
      }
      lines.push("      </trkpt>");
    }
    lines.push("    </trkseg>");
  }

  lines.push("  </trk>", "</gpx>", "");
  return lines.join("\n");
}

// ---------------------------------------------------------------------------------------------------------------
// Values that were not measured (shared with the summary screen)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Moving time of a run, or null when nothing observed it: treadmill (no GPS), or a GPS run without any accepted
 * position (the engine then reports 0, which would read as "never moved").
 */
export function knownMovingMs(summary: Pick<RunSummary, "movingMs" | "distanceSource" | "quality">): number | null {
  const moving = summary.movingMs;
  if (typeof moving !== "number" || !Number.isFinite(moving) || moving < 0) return null;
  return summary.distanceSource === "gps" && summary.quality.acceptedFixes > 0 ? moving : null;
}

/**
 * Whether the distance (and so the pace) of a lap is known. A run without distance has none for any lap. On a
 * treadmill the distance is only known for the whole run: a lap marked during the run carries none (the engine stores
 * 0), only a single final lap covering the whole run has the distance of the run.
 */
export function isLapDistanceKnown(
  lap: Lap,
  laps: readonly Lap[],
  run: { mode: RunMode; distanceSource: RunSummary["distanceSource"] },
): boolean {
  if (run.distanceSource === "none") return false;
  if (run.mode !== "treadmill") return true;
  return laps.length === 1 && lap.kind === "final";
}

// ---------------------------------------------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------------------------------------------

/** Rows of the summary section, in order. The unit is part of the key and should be in the localized label. */
export const CSV_SUMMARY_FIELDS = [
  "title",
  "mode",
  "startedAt",
  "endedAt",
  "elapsedS",
  "activeS",
  "pausedS",
  "observedS",
  "movingS",
  "unobservedS",
  "distanceM",
  "distanceSource",
  "avgPaceSecPerKm",
  "avgSpeedKmh",
  "activeKcal",
  "calorieStatus",
  "calorieModel",
  "steps",
  "stepSource",
  "cadenceSpm",
  "elevationGainM",
  "elevationLossM",
  "gapCount",
  "coverage",
  "algorithmVersion",
] as const;

/** Columns of the laps table, in order. */
export const CSV_LAP_COLUMNS = ["number", "kind", "startActiveS", "durationS", "distanceM", "paceSecPerKm", "complete"] as const;

export type CsvSummaryField = (typeof CSV_SUMMARY_FIELDS)[number];
export type CsvLapColumn = (typeof CSV_LAP_COLUMNS)[number];

export interface CsvLabels {
  /** Header of the summary section, e.g. "Donnée" / "Valeur". */
  field: string;
  value: string;
  summary: Record<CsvSummaryField, string>;
  laps: Record<CsvLapColumn, string>;
}

export interface CsvMeta {
  title: string | null;
  mode: RunMode;
  labels: CsvLabels;
}

const CRLF = "\r\n";
const BOM = "\uFEFF";

/** Fixed decimals with trailing zeros removed; empty for a missing, non finite or negative value. */
function csvNumber(value: number | null | undefined, fractionDigits: number): string {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return "";
  const text = value.toFixed(fractionDigits);
  return fractionDigits > 0 ? text.replace(/\.?0+$/, "") : text;
}

const seconds = (ms: number | null | undefined) => csvNumber(typeof ms === "number" ? ms / 1000 : null, 3);

/** RFC 4180 field. Text starting like a formula is prefixed with ' so that a spreadsheet does not evaluate it. */
export function csvField(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, "\"\"")}"` : safe;
}

const csvRow = (fields: readonly string[]) => fields.map(csvField).join(",");

function summaryValues(summary: RunSummary, meta: CsvMeta): Record<CsvSummaryField, string> {
  return {
    title: meta.title ?? "",
    mode: meta.mode,
    startedAt: isoTime(summary.startedAt) ?? "",
    endedAt: isoTime(summary.endedAt) ?? "",
    elapsedS: seconds(summary.elapsedMs),
    activeS: seconds(summary.activeMs),
    pausedS: seconds(summary.pausedMs),
    observedS: seconds(summary.observedMs),
    movingS: seconds(knownMovingMs(summary)),
    unobservedS: seconds(summary.unobservedMs),
    distanceM: csvNumber(summary.distanceM, 2),
    distanceSource: summary.distanceSource,
    avgPaceSecPerKm: csvNumber(summary.avgPaceSecPerKm, 2),
    avgSpeedKmh: csvNumber(summary.avgSpeedMps === null ? null : summary.avgSpeedMps * 3.6, 3),
    activeKcal: csvNumber(summary.calories.activeKcal, 1),
    calorieStatus: summary.calories.status,
    calorieModel: summary.calories.activeKcal === null ? "" : summary.calories.model,
    steps: csvNumber(summary.steps.count, 0),
    stepSource: summary.steps.source,
    cadenceSpm: csvNumber(summary.steps.cadenceSpm, 1),
    elevationGainM: csvNumber(summary.elevation.gainM, 1),
    elevationLossM: csvNumber(summary.elevation.lossM, 1),
    gapCount: csvNumber(summary.quality.gapCount, 0),
    coverage: csvNumber(summary.quality.coverage, 4),
    algorithmVersion: summary.algorithmVersion,
  };
}

function lapValues(lap: Lap, position: number, distanceKnown: boolean): Record<CsvLapColumn, string> {
  return {
    number: String(position + 1),
    kind: lap.kind,
    startActiveS: seconds(lap.startActiveMs),
    durationS: seconds(lap.durationMs),
    distanceM: distanceKnown ? csvNumber(lap.distanceM, 2) : "",
    paceSecPerKm: distanceKnown ? csvNumber(lap.paceSecPerKm, 2) : "",
    complete: lap.complete ? "true" : "false",
  };
}

/** Summary rows, an empty line, then the laps table (header row then one row per lap). */
export function toCsv(summary: RunSummary, laps: readonly Lap[], meta: CsvMeta): string {
  const values = summaryValues(summary, meta);
  const rows: string[] = [csvRow([meta.labels.field, meta.labels.value])];
  for (const field of CSV_SUMMARY_FIELDS) rows.push(csvRow([meta.labels.summary[field], values[field]]));
  rows.push("");
  rows.push(csvRow(CSV_LAP_COLUMNS.map((column) => meta.labels.laps[column])));
  const run = { mode: meta.mode, distanceSource: summary.distanceSource };
  laps.forEach((lap, position) => {
    const lapRow = lapValues(lap, position, isLapDistanceKnown(lap, laps, run));
    rows.push(csvRow(CSV_LAP_COLUMNS.map((column) => lapRow[column])));
  });
  return `${BOM}${rows.join(CRLF)}${CRLF}`;
}
